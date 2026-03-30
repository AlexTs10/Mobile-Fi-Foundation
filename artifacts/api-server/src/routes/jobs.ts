import { Router, type IRouter } from "express";
import multer from "multer";
import { parse } from "csv-parse/sync";
import { db } from "@workspace/db";
import {
  jobsTable,
  jobAssignmentsTable,
  lineItemsTable,
  usersTable,
  changeOrdersTable,
  drawRequestLineItemsTable,
  drawRequestsTable,
  auditLogTable,
  sowTemplatesTable,
  sowTemplateLineItemsTable,
  jobMilestoneDatesTable,
  jobCostPerSqftTable,
  missingLineItemRequestsTable,
  contractorRequestsTable,
  vendorPaymentRequestsTable,
  materialsSpendingTable,
  templateCostAccuracyLogTable,
  invitesTable,
} from "@workspace/db/schema";
import { eq, inArray, sql, and, isNotNull, ne } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";
import materialsSpendingRouter from "./materials-spending.js";

const router: IRouter = Router();
const upload = multer({ storage: multer.memoryStorage() });

// GET /api/jobs — all jobs or contractor-filtered
router.get("/", authenticateToken, async (req, res) => {
  const user = req.user!;

  if (user.role === "contractor") {
    const assignments = await db
      .select({ jobId: jobAssignmentsTable.jobId })
      .from(jobAssignmentsTable)
      .where(eq(jobAssignmentsTable.userId, user.id));

    const jobIds = assignments.map((a) => a.jobId);

    if (jobIds.length === 0) {
      res.json([]);
      return;
    }

    const jobs = await db
      .select({
        id: jobsTable.id,
        address: jobsTable.address,
        status: jobsTable.status,
        createdByUserId: jobsTable.createdByUserId,
        createdAt: jobsTable.createdAt,
        lineItemCount: sql<number>`count(${lineItemsTable.id})::int`,
        totalBudgeted: sql<number>`coalesce(sum(${lineItemsTable.totalBudgeted}::numeric), 0)::float + coalesce((
          select sum(co.amount_requested::numeric)
          from change_orders co
          join line_items co_li on co_li.id = co.line_item_id
          where co_li.job_id = ${jobsTable.id}
          and co_li.assigned_to_user_id = ${user.id}
          and co.status = 'approved'
        ), 0)::float`,
        totalDrawn: sql<number>`coalesce((
          select sum(drli.dollar_amount::numeric)
          from draw_request_line_items drli
          join draw_requests dr on dr.id = drli.draw_request_id
          join line_items li on li.id = drli.line_item_id
          where li.job_id = ${jobsTable.id}
          and li.assigned_to_user_id = ${user.id}
          and dr.status in ('approved', 'paid')
        ), 0)::float`,
      })
      .from(jobsTable)
      .leftJoin(lineItemsTable, and(eq(lineItemsTable.jobId, jobsTable.id), eq(lineItemsTable.assignedToUserId, user.id)))
      .where(inArray(jobsTable.id, jobIds))
      .groupBy(jobsTable.id);

    res.json(jobs);
    return;
  }

  const jobs = await db
    .select({
      id: jobsTable.id,
      address: jobsTable.address,
      status: jobsTable.status,
      createdByUserId: jobsTable.createdByUserId,
      createdAt: jobsTable.createdAt,
      lineItemCount: sql<number>`count(${lineItemsTable.id})::int`,
      totalBudgeted: sql<number>`coalesce(sum(${lineItemsTable.totalBudgeted}::numeric), 0)::float`,
    })
    .from(jobsTable)
    .leftJoin(lineItemsTable, eq(lineItemsTable.jobId, jobsTable.id))
    .groupBy(jobsTable.id)
    .orderBy(jobsTable.createdAt);

  res.json(jobs);
});

// POST /api/jobs — create job (pm/owner only)
router.post(
  "/",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const { address, status, sqft, renovationType } = req.body;
    if (!address || !status) {
      res.status(400).json({ error: "address and status are required" });
      return;
    }

    const sqftVal = sqft != null ? parseInt(String(sqft)) : null;
    if (sqftVal !== null && (isNaN(sqftVal) || sqftVal <= 0)) {
      res.status(400).json({ error: "sqft must be a positive integer" });
      return;
    }

    const [job] = await db
      .insert(jobsTable)
      .values({
        address,
        status,
        createdByUserId: req.user!.id,
        sqft: sqftVal,
        renovationType: renovationType?.trim() || null,
      })
      .returning();

    // Assign creator to job
    await db
      .insert(jobAssignmentsTable)
      .values({ jobId: job.id, userId: req.user!.id });

    res.status(201).json(job);
  }
);

// PATCH /api/jobs/:id/status — update job status (pm/owner only)
router.patch(
  "/:id/status",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid job id" }); return; }

    const { status, stageDate } = req.body;
    const validStatuses = ["active", "complete", "under_contract", "under_renovation", "listed", "closed", "archived"];
    if (!status || !validStatuses.includes(status)) {
      res.status(400).json({ error: `status must be one of: ${validStatuses.join(", ")}` });
      return;
    }

    const [job] = await db
      .select()
      .from(jobsTable)
      .where(eq(jobsTable.id, id))
      .limit(1);

    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const [updated] = await db
      .update(jobsTable)
      .set({ status })
      .where(eq(jobsTable.id, id))
      .returning();

    await db.insert(auditLogTable).values({
      userId: req.user!.id,
      action: `job_status_changed: ${job.status} → ${status}`,
      recordType: "job",
      recordId: id,
    });

    if (stageDate && status !== job.status) {
      const recordDate = stageDate.trim();
      await db.insert(jobMilestoneDatesTable).values({
        jobId: id,
        stage: status,
        dateRecorded: recordDate,
        recordedByUserId: req.user!.id,
      });
    }

    if (status === "complete" && job.status !== "complete") {
      const { runCostAccuracyForJob } = await import("./template-cost-accuracy.js");
      runCostAccuracyForJob(id).catch(() => {});
    }

    res.json(updated);
  }
);

// POST /api/jobs/:id/submit-sow — submit SOW, lock editing, move job to active (pm/owner only)
router.post(
  "/:id/submit-sow",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid job id" }); return; }

    const [job] = await db
      .select()
      .from(jobsTable)
      .where(eq(jobsTable.id, id))
      .limit(1);

    if (!job) { res.status(404).json({ error: "Job not found" }); return; }

    if (job.status !== "under_contract") {
      res.status(400).json({ error: "Only jobs with status under_contract can have their SOW submitted" });
      return;
    }

    const now = new Date();
    const [updated] = await db
      .update(jobsTable)
      .set({ status: "active", sowSubmittedAt: now, sowSubmittedBy: req.user!.id })
      .where(eq(jobsTable.id, id))
      .returning();

    await db.insert(auditLogTable).values({
      userId: req.user!.id,
      action: "sow_submitted",
      recordType: "job",
      recordId: id,
    });

    res.json(updated);
  }
);

// POST /api/jobs/:id/line-items/:itemId/pm-edit — PM edits amount post-SOW (creates approved CO)
router.post(
  "/:id/line-items/:itemId/pm-edit",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const jobId = parseInt(req.params.id);
    const itemId = parseInt(req.params.itemId);
    if (isNaN(jobId) || isNaN(itemId)) {
      res.status(400).json({ error: "Invalid id" }); return;
    }

    const { field, value, reason } = req.body as {
      field: string; value: string; reason: string;
    };

    if (!["quantity", "pricePerUnit"].includes(field)) {
      res.status(400).json({ error: "field must be quantity or pricePerUnit" }); return;
    }
    if (!reason || reason.trim().length < 20) {
      res.status(400).json({ error: "reason must be at least 20 characters" }); return;
    }

    const [job] = await db.select().from(jobsTable).where(eq(jobsTable.id, jobId)).limit(1);
    if (!job) { res.status(404).json({ error: "Job not found" }); return; }
    if (job.status !== "active" && job.status !== "complete") {
      res.status(400).json({ error: "Job must be active or complete for PM edits" }); return;
    }

    const [lineItem] = await db
      .select()
      .from(lineItemsTable)
      .where(and(eq(lineItemsTable.id, itemId), eq(lineItemsTable.jobId, jobId)))
      .limit(1);
    if (!lineItem) { res.status(404).json({ error: "Line item not found" }); return; }

    const currentQty = parseFloat(lineItem.quantity);
    const currentPpu = parseFloat(lineItem.pricePerUnit);
    const oldTotal = currentQty * currentPpu;

    const newQty = field === "quantity" ? parseFloat(value) : currentQty;
    const newPpu = field === "pricePerUnit" ? parseFloat(value) : currentPpu;

    if (isNaN(newQty) || isNaN(newPpu) || newQty < 0 || newPpu < 0) {
      res.status(400).json({ error: "Invalid numeric value" }); return;
    }

    const newTotal = newQty * newPpu;
    const amountDelta = (newTotal - oldTotal).toFixed(2);

    const updateData: Record<string, string> = {};
    if (field === "quantity") updateData.quantity = String(newQty);
    if (field === "pricePerUnit") updateData.pricePerUnit = String(newPpu);

    const [updated] = await db
      .update(lineItemsTable)
      .set(updateData)
      .where(eq(lineItemsTable.id, itemId))
      .returning();

    await db.insert(changeOrdersTable).values({
      jobId,
      lineItemId: itemId,
      requestedByUserId: req.user!.id,
      amountRequested: amountDelta,
      trade: lineItem.trade,
      description: reason.trim(),
      status: "approved",
      adminInitiated: true,
      adminInitiatedBy: req.user!.id,
      adminReason: reason.trim(),
      pmExplanation: reason.trim(),
    });

    await db.insert(auditLogTable).values({
      userId: req.user!.id,
      action: "line_item_amount_changed_post_sow",
      recordType: "line_item",
      recordId: itemId,
    });

    res.json(updated);
  }
);

// DELETE /api/jobs/:id — delete job (owner only)
router.delete(
  "/:id",
  authenticateToken,
  requireRole("owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid job id" }); return; }

    const [job] = await db
      .select()
      .from(jobsTable)
      .where(eq(jobsTable.id, id))
      .limit(1);

    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    try {
      await db.transaction(async (tx) => {
        // Collect IDs needed for cascades
        const drawReqs = await tx
          .select({ id: drawRequestsTable.id })
          .from(drawRequestsTable)
          .where(eq(drawRequestsTable.jobId, id));
        const drawReqIds = drawReqs.map((r) => r.id);

        // 1. draw_request_line_items (child of draw_requests and line_items)
        if (drawReqIds.length > 0) {
          await tx
            .delete(drawRequestLineItemsTable)
            .where(inArray(drawRequestLineItemsTable.drawRequestId, drawReqIds));
        }

        // 2. vendor_payment_requests
        await tx
          .delete(vendorPaymentRequestsTable)
          .where(eq(vendorPaymentRequestsTable.jobId, id));

        // 3. template_cost_accuracy_log
        await tx
          .delete(templateCostAccuracyLogTable)
          .where(eq(templateCostAccuracyLogTable.jobId, id));

        // 4. contractor_requests
        await tx
          .delete(contractorRequestsTable)
          .where(eq(contractorRequestsTable.jobId, id));

        // 5. missing_line_item_requests
        await tx
          .delete(missingLineItemRequestsTable)
          .where(eq(missingLineItemRequestsTable.jobId, id));

        // 6. change_orders
        await tx
          .delete(changeOrdersTable)
          .where(eq(changeOrdersTable.jobId, id));

        // 7. draw_requests
        await tx
          .delete(drawRequestsTable)
          .where(eq(drawRequestsTable.jobId, id));

        // 8. line_items — children before parents (self-referencing FK)
        await tx
          .delete(lineItemsTable)
          .where(
            and(
              eq(lineItemsTable.jobId, id),
              isNotNull(lineItemsTable.parentLineItemId)
            )
          );
        await tx
          .delete(lineItemsTable)
          .where(eq(lineItemsTable.jobId, id));

        // 9. job_assignments
        await tx
          .delete(jobAssignmentsTable)
          .where(eq(jobAssignmentsTable.jobId, id));

        // 10. invites
        await tx
          .delete(invitesTable)
          .where(eq(invitesTable.jobId, id));

        // 11. materials_spending
        await tx
          .delete(materialsSpendingTable)
          .where(eq(materialsSpendingTable.jobId, id));

        // 12. job_milestone_dates
        await tx
          .delete(jobMilestoneDatesTable)
          .where(eq(jobMilestoneDatesTable.jobId, id));

        // 13. job_cost_per_sqft
        await tx
          .delete(jobCostPerSqftTable)
          .where(eq(jobCostPerSqftTable.jobId, id));

        // 14. the job itself
        await tx.delete(jobsTable).where(eq(jobsTable.id, id));
      });
    } catch (err) {
      console.error("Failed to delete job:", err);
      res.status(500).json({ error: "Failed to delete job" });
      return;
    }

    await db.insert(auditLogTable).values({
      userId: req.user!.id,
      action: `job_deleted: ${job.address}`,
      recordType: "job",
      recordId: id,
    });

    res.json({ success: true });
  }
);

// GET /api/jobs/:id/line-items/budget — per line item budget summary (leaf items only)
router.get("/:id/line-items/budget", authenticateToken, async (req, res) => {
  const jobId = parseInt(req.params.id);
  const user = req.user!;

  // Fetch ALL job line items first — needed to correctly identify parents
  const allJobLineItems = await db
    .select()
    .from(lineItemsTable)
    .where(eq(lineItemsTable.jobId, jobId));

  // Determine which items are parents from the full set (not a filtered subset)
  const parentIds = new Set(
    allJobLineItems
      .filter((li) => li.parentLineItemId !== null)
      .map((li) => li.parentLineItemId as number)
  );

  // Now filter to leaf items only, then apply contractor filter
  const allLeafItems = allJobLineItems.filter((li) => !parentIds.has(li.id));

  const leafItems = user.role === "contractor"
    ? allLeafItems.filter((li) => li.assignedToUserId === user.id)
    : allLeafItems;

  const result = await Promise.all(
    leafItems.map(async (li) => {
      const coRows = await db
        .select({
          costType: changeOrdersTable.costType,
          total: sql<string>`coalesce(sum(${changeOrdersTable.amountRequested}::numeric), 0)`,
        })
        .from(changeOrdersTable)
        .where(
          and(
            eq(changeOrdersTable.lineItemId, li.id),
            eq(changeOrdersTable.status, "approved")
          )
        )
        .groupBy(changeOrdersTable.costType);

      const approvedChangeOrderTotal = coRows.reduce((s, r) => s + parseFloat(r.total || "0"), 0);
      const laborCOTotal = parseFloat(coRows.find(r => r.costType === "labor")?.total || "0");
      const constructionMaterialsCOTotal = parseFloat(coRows.find(r => r.costType === "constructionMaterials")?.total || "0");
      const designMaterialsCOTotal = parseFloat(coRows.find(r => r.costType === "designMaterials")?.total || "0");
      const generalCOTotal = coRows.reduce((s, r) => r.costType !== "labor" && r.costType !== "constructionMaterials" && r.costType !== "designMaterials" ? s + parseFloat(r.total || "0") : s, 0);
      const totalBudgeted = parseFloat(li.totalBudgeted);
      // Contractors may only draw against the labor portion of the budget;
      // construction and design materials are procured separately by Neumann Homes.
      const laborBudgeted = parseFloat(li.quantity) * parseFloat(li.pricePerUnit);
      const effectiveBudgeted = user.role === "contractor" ? laborBudgeted : totalBudgeted;
      const totalAuthorized = effectiveBudgeted + approvedChangeOrderTotal;

      const [drawnRow] = await db
        .select({
          total: sql<string>`coalesce(sum(${drawRequestLineItemsTable.dollarAmount}::numeric), 0)`,
        })
        .from(drawRequestLineItemsTable)
        .innerJoin(
          drawRequestsTable,
          eq(drawRequestsTable.id, drawRequestLineItemsTable.drawRequestId)
        )
        .where(
          and(
            eq(drawRequestLineItemsTable.lineItemId, li.id),
            inArray(drawRequestsTable.status, ["approved", "paid"])
          )
        );

      const totalDrawn = parseFloat(drawnRow?.total || "0");

      const [pendingRow] = await db
        .select({
          total: sql<string>`coalesce(sum(${drawRequestLineItemsTable.dollarAmount}::numeric), 0)`,
        })
        .from(drawRequestLineItemsTable)
        .innerJoin(
          drawRequestsTable,
          eq(drawRequestsTable.id, drawRequestLineItemsTable.drawRequestId)
        )
        .where(
          and(
            eq(drawRequestLineItemsTable.lineItemId, li.id),
            eq(drawRequestsTable.status, "pending")
          )
        );

      const pendingAmount = parseFloat(pendingRow?.total || "0");
      const remaining = totalAuthorized - totalDrawn;
      const percentDrawn =
        totalAuthorized > 0 ? (totalDrawn / totalAuthorized) * 100 : 0;

      let maxRequestablePercent = 0;
      for (const pct of [20, 40, 60, 80, 100]) {
        if (totalDrawn + (totalAuthorized * pct) / 100 <= totalAuthorized + 0.01) {
          maxRequestablePercent = pct;
        }
      }

      const parentItem = li.parentLineItemId
        ? allJobLineItems.find((p) => p.id === li.parentLineItemId) ?? null
        : null;

      return {
        lineItemId: li.id,
        parentLineItemId: li.parentLineItemId,
        parentTrade: parentItem?.trade ?? null,
        trade: li.trade,
        description: li.description,
        totalBudgeted,
        approvedChangeOrderTotal,
        laborCOTotal,
        constructionMaterialsCOTotal,
        designMaterialsCOTotal,
        generalCOTotal,
        totalAuthorized,
        totalDrawn,
        pendingAmount,
        remaining,
        percentDrawn: parseFloat(percentDrawn.toFixed(1)),
        maxRequestablePercent,
      };
    })
  );

  res.json(result);
});

// GET /api/jobs/:id/sow — full SOW hierarchy with remaining balances per leaf item (pm/ops/owner)
router.get("/:id/sow", authenticateToken, requireRole("pm", "ops", "owner"), async (req, res) => {
  const jobId = parseInt(req.params.id);
  if (isNaN(jobId)) { res.status(400).json({ error: "Invalid id" }); return; }

  const allItems = await db.select().from(lineItemsTable).where(eq(lineItemsTable.jobId, jobId));

  const parentIds = new Set(
    allItems.filter((li) => li.parentLineItemId !== null).map((li) => li.parentLineItemId as number)
  );
  const parents = allItems.filter((li) => li.parentLineItemId === null);
  const leaves = allItems.filter((li) => li.parentLineItemId !== null && !parentIds.has(li.id));

  const result = await Promise.all(
    parents.map(async (parent) => {
      const parentLeaves = leaves.filter((c) => c.parentLineItemId === parent.id);
      const childrenWithBalance = await Promise.all(
        parentLeaves.map(async (child) => {
          const [drawnRow] = await db
            .select({ total: sql<string>`coalesce(sum(${drawRequestLineItemsTable.dollarAmount}::numeric), 0)` })
            .from(drawRequestLineItemsTable)
            .innerJoin(drawRequestsTable, eq(drawRequestsTable.id, drawRequestLineItemsTable.drawRequestId))
            .where(
              and(
                eq(drawRequestLineItemsTable.lineItemId, child.id),
                inArray(drawRequestsTable.status, ["approved", "paid"])
              )
            );
          const totalBudgeted = parseFloat(child.totalBudgeted);
          const totalDrawn = parseFloat(drawnRow?.total || "0");
          return {
            id: child.id,
            description: child.description,
            trade: child.trade,
            totalBudgeted,
            totalDrawn,
            remaining: totalBudgeted - totalDrawn,
          };
        })
      );
      return { id: parent.id, trade: parent.trade, children: childrenWithBalance };
    })
  );

  res.json(result.filter((p) => p.children.length > 0));
});

// Materials spending sub-router — must be before /:id
router.use("/:id/materials-spending", materialsSpendingRouter);

// GET /api/jobs/public — no auth, all non-archived jobs for PM approval matching and guest link creation
router.get("/public", async (_req, res) => {
  const jobs = await db
    .select({ id: jobsTable.id, address: jobsTable.address })
    .from(jobsTable)
    .where(ne(jobsTable.status, "archived"))
    .orderBy(jobsTable.address);

  res.json(jobs);
});

// PATCH /api/jobs/:id/line-items/reorder — batch update displayOrder (pm/owner only)
router.patch(
  "/:id/line-items/reorder",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const jobId = parseInt(req.params.id);
    if (isNaN(jobId)) { res.status(400).json({ error: "Invalid job id" }); return; }

    const { items } = req.body as { items: { id: number; displayOrder: number }[] };
    if (!Array.isArray(items) || items.length === 0) {
      res.status(400).json({ error: "items must be a non-empty array" });
      return;
    }

    // Validate all items belong to this job
    const ids = items.map((i) => i.id);
    const existing = await db
      .select({ id: lineItemsTable.id })
      .from(lineItemsTable)
      .where(and(eq(lineItemsTable.jobId, jobId), inArray(lineItemsTable.id, ids)));

    if (existing.length !== ids.length) {
      res.status(400).json({ error: "One or more items do not belong to this job" });
      return;
    }

    // Batch update displayOrder
    await Promise.all(
      items.map((item) =>
        db
          .update(lineItemsTable)
          .set({ displayOrder: item.displayOrder })
          .where(eq(lineItemsTable.id, item.id))
      )
    );

    res.json({ success: true });
  }
);

// GET /api/jobs/:id — job detail with nested line items
router.get("/:id", authenticateToken, async (req, res) => {
  const jobId = parseInt(req.params.id);
  const user = req.user!;

  const [job] = await db
    .select()
    .from(jobsTable)
    .where(eq(jobsTable.id, jobId))
    .limit(1);

  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  // Contractors can only access jobs they're assigned to
  if (user.role === "contractor") {
    const myAssignments = await db
      .select()
      .from(jobAssignmentsTable)
      .where(eq(jobAssignmentsTable.userId, user.id));

    const myJobIds = myAssignments.map((a) => a.jobId);
    if (!myJobIds.includes(jobId)) {
      res.status(403).json({ error: "Access denied" });
      return;
    }
  }

  // Fetch all line items with assigned user name and parentLineItemId
  const allLineItems = await db
    .select({
      id: lineItemsTable.id,
      jobId: lineItemsTable.jobId,
      parentLineItemId: lineItemsTable.parentLineItemId,
      isGroup: lineItemsTable.isGroup,
      trade: lineItemsTable.trade,
      name: lineItemsTable.name,
      description: lineItemsTable.description,
      laborDescription: lineItemsTable.laborDescription,
      constructionMaterialsDescription: lineItemsTable.constructionMaterialsDescription,
      designMaterialsDescription: lineItemsTable.designMaterialsDescription,
      quantity: lineItemsTable.quantity,
      unit: lineItemsTable.unit,
      pricePerUnit: lineItemsTable.pricePerUnit,
      totalBudgeted: lineItemsTable.totalBudgeted,
      materialsQuantity: lineItemsTable.materialsQuantity,
      materialsUnit: lineItemsTable.materialsUnit,
      materialsCostPerUnit: lineItemsTable.materialsCostPerUnit,
      materialsTotal: lineItemsTable.materialsTotal,
      constructionMaterialsPurchaserType: lineItemsTable.constructionMaterialsPurchaserType,
      constructionMaterialsPurchasedBy: lineItemsTable.constructionMaterialsPurchasedBy,
      designMaterialsQuantity: lineItemsTable.designMaterialsQuantity,
      designMaterialsUnit: lineItemsTable.designMaterialsUnit,
      designMaterialsCostPerUnit: lineItemsTable.designMaterialsCostPerUnit,
      designMaterialsTotal: lineItemsTable.designMaterialsTotal,
      designMaterialsPurchaserType: lineItemsTable.designMaterialsPurchaserType,
      designMaterialsPurchasedBy: lineItemsTable.designMaterialsPurchasedBy,
      assignedToUserId: lineItemsTable.assignedToUserId,
      laborAssignedToUserId: lineItemsTable.laborAssignedToUserId,
      assignedToUserName: usersTable.name,
      placeholderName: lineItemsTable.placeholderName,
      displayOrder: lineItemsTable.displayOrder,
      wasMissingFromSow: lineItemsTable.wasMissingFromSow,
      postSowAddition: lineItemsTable.postSowAddition,
      createdAt: lineItemsTable.createdAt,
    })
    .from(lineItemsTable)
    .leftJoin(usersTable, eq(usersTable.id, lineItemsTable.assignedToUserId))
    .where(eq(lineItemsTable.jobId, jobId))
    .orderBy(lineItemsTable.displayOrder, lineItemsTable.id);

  // Compute parent IDs from ALL items — must happen before any filtering
  const parentIdSet = new Set(
    allLineItems
      .filter((li) => li.parentLineItemId !== null)
      .map((li) => li.parentLineItemId as number)
  );

  // Contractors: return only their assigned leaf items as a flat list (non-actionable parents excluded)
  if (user.role === "contractor") {
    const contractorLeaves = allLineItems
      .filter((li) => !parentIdSet.has(li.id) && li.assignedToUserId === user.id)
      .map((li) => ({ ...li, children: [] as typeof allLineItems }));
    res.json({ ...job, lineItems: contractorLeaves });
    return;
  }

  // Privileged users: build nested structure with parent items as category containers
  const itemMap = new Map(allLineItems.map((li) => [li.id, { ...li, children: [] as typeof allLineItems }]));
  const rootItems: (typeof allLineItems[number] & { children: typeof allLineItems })[] = [];

  for (const li of allLineItems) {
    const hasParentInMap = li.parentLineItemId !== null && itemMap.has(li.parentLineItemId);
    if (hasParentInMap) {
      itemMap.get(li.parentLineItemId!)!.children.push(li);
    } else {
      rootItems.push(itemMap.get(li.id)!);
    }
  }

  // Zero budget fields on parent items: only leaf items own budget
  for (const item of rootItems) {
    if (item.children.length > 0) {
      item.totalBudgeted = "0";
      item.quantity = "0";
      item.pricePerUnit = "0";
    }
  }

  res.json({ ...job, lineItems: rootItems });
});

// POST /api/jobs/:id/line-items — add line item (pm/owner only)
router.post(
  "/:id/line-items",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const jobId = parseInt(req.params.id);
    const user = req.user!;
    const {
      trade,
      description,
      laborDescription,
      constructionMaterialsDescription,
      designMaterialsDescription,
      quantity,
      unit,
      pricePerUnit,
      assignedToUserId,
      placeholderName,
      parentLineItemId,
      postSowReason,
      materialsQuantity,
      materialsUnit,
      materialsCostPerUnit,
      designMaterialsQuantity,
      designMaterialsUnit,
      designMaterialsCostPerUnit,
    } = req.body;

    const isCategory = !parentLineItemId;

    if (!trade) {
      res.status(400).json({ error: "Missing required fields" });
      return;
    }

    if (!isCategory) {
      // Sub-items require budget fields and an assignment; description is optional
      if (quantity == null || !unit || pricePerUnit == null) {
        res.status(400).json({ error: "Missing required fields" });
        return;
      }

      if (!assignedToUserId && !placeholderName) {
        res.status(400).json({
          error: "Either assignedToUserId or placeholderName is required",
        });
        return;
      }

      if (assignedToUserId && placeholderName) {
        res.status(400).json({
          error: "Cannot set both assignedToUserId and placeholderName",
        });
        return;
      }
    }

    // Fetch the job to check status for post-SOW detection
    const [job] = await db
      .select()
      .from(jobsTable)
      .where(eq(jobsTable.id, jobId))
      .limit(1);

    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const isPostSow = job.status === "active" || job.status === "complete";

    // Reason is only required for child line items (not trade group headers)
    if (isPostSow && !isCategory) {
      if (!postSowReason || postSowReason.trim().length < 20) {
        res.status(400).json({
          error: "A reason of at least 20 characters is required when adding a line item to an active or complete job",
        });
        return;
      }
    }

    // Validate parentLineItemId if provided
    if (parentLineItemId != null) {
      const parentId = parseInt(String(parentLineItemId));
      if (isNaN(parentId)) {
        res.status(400).json({ error: "Invalid parentLineItemId" });
        return;
      }

      const [parent] = await db
        .select()
        .from(lineItemsTable)
        .where(and(eq(lineItemsTable.id, parentId), eq(lineItemsTable.jobId, jobId)))
        .limit(1);

      if (!parent) {
        res.status(400).json({ error: "Parent line item not found in this job" });
        return;
      }

      // Parent must itself be a root item (no grandchildren)
      if (parent.parentLineItemId !== null) {
        res.status(400).json({ error: "Cannot nest more than one level deep" });
        return;
      }

      // Parent cannot have existing draw requests against it
      const drawnAgainstParent = await db
        .select({ id: drawRequestLineItemsTable.id })
        .from(drawRequestLineItemsTable)
        .where(eq(drawRequestLineItemsTable.lineItemId, parentId))
        .limit(1);

      if (drawnAgainstParent.length > 0) {
        res.status(400).json({
          error: "Cannot add sub-items to a line item that already has draw requests",
        });
        return;
      }
    }

    const qty = parseFloat(quantity);
    const ppu = parseFloat(pricePerUnit);
    const laborTotal = qty * ppu;

    // Compute materials total if materials fields are provided
    const matQty = materialsQuantity != null && materialsQuantity !== "" ? parseFloat(materialsQuantity) : null;
    const matCpu = materialsCostPerUnit != null && materialsCostPerUnit !== "" ? parseFloat(materialsCostPerUnit) : null;
    const matTotal = matQty !== null && matCpu !== null ? matQty * matCpu : 0;

    // Compute design materials total if design materials fields are provided
    const desQty = designMaterialsQuantity != null && designMaterialsQuantity !== "" ? parseFloat(designMaterialsQuantity) : null;
    const desCpu = designMaterialsCostPerUnit != null && designMaterialsCostPerUnit !== "" ? parseFloat(designMaterialsCostPerUnit) : null;
    const desTotal = desQty !== null && desCpu !== null ? desQty * desCpu : 0;

    const total = (laborTotal + matTotal + desTotal).toFixed(2);

    // Calculate displayOrder: max existing + 1 within same scope (root or under parent)
    const [maxOrderRow] = await db
      .select({ maxOrder: sql<number>`coalesce(max(${lineItemsTable.displayOrder}), 0)` })
      .from(lineItemsTable)
      .where(eq(lineItemsTable.jobId, jobId));
    const nextDisplayOrder = (maxOrderRow?.maxOrder ?? 0) + 1;

    const [lineItem] = await db
      .insert(lineItemsTable)
      .values({
        jobId,
        parentLineItemId: parentLineItemId != null ? parseInt(String(parentLineItemId)) : null,
        isGroup: isCategory,
        trade,
        description: "",
        laborDescription: laborDescription || null,
        constructionMaterialsDescription: constructionMaterialsDescription || null,
        designMaterialsDescription: designMaterialsDescription || null,
        quantity: qty.toString(),
        unit,
        pricePerUnit: ppu.toString(),
        totalBudgeted: total,
        materialsQuantity: matQty !== null ? matQty.toString() : null,
        materialsUnit: materialsUnit || null,
        materialsCostPerUnit: matCpu !== null ? matCpu.toString() : null,
        materialsTotal: matQty !== null && matCpu !== null ? matTotal.toFixed(2) : null,
        designMaterialsQuantity: desQty !== null ? desQty.toString() : null,
        designMaterialsUnit: designMaterialsUnit || null,
        designMaterialsCostPerUnit: desCpu !== null ? desCpu.toString() : null,
        designMaterialsTotal: desQty !== null && desCpu !== null ? desTotal.toFixed(2) : null,
        assignedToUserId: assignedToUserId ? parseInt(assignedToUserId) : null,
        placeholderName: placeholderName || null,
        postSowAddition: isPostSow,
        postSowReason: isPostSow && postSowReason ? postSowReason.trim() : null,
        wasMissingFromSow: isPostSow,
        addedByUserId: user.id,
        displayOrder: nextDisplayOrder,
      })
      .returning();

    // If assigned to a user, create job assignment if not exists
    if (assignedToUserId) {
      const existing = await db
        .select()
        .from(jobAssignmentsTable)
        .where(eq(jobAssignmentsTable.jobId, jobId));

      const userAlreadyAssigned = existing.some(
        (a) => a.userId === parseInt(assignedToUserId)
      );
      if (!userAlreadyAssigned) {
        await db.insert(jobAssignmentsTable).values({
          jobId,
          userId: parseInt(assignedToUserId),
        });
      }
    }

    if (isPostSow) {
      await db.insert(auditLogTable).values({
        userId: user.id,
        action: "line_item_added_post_sow",
        recordType: "line_item",
        recordId: lineItem.id,
      });
    }

    // Fetch with user name
    const [full] = await db
      .select({
        id: lineItemsTable.id,
        jobId: lineItemsTable.jobId,
        parentLineItemId: lineItemsTable.parentLineItemId,
        trade: lineItemsTable.trade,
        description: lineItemsTable.description,
        quantity: lineItemsTable.quantity,
        unit: lineItemsTable.unit,
        pricePerUnit: lineItemsTable.pricePerUnit,
        totalBudgeted: lineItemsTable.totalBudgeted,
        materialsQuantity: lineItemsTable.materialsQuantity,
        materialsUnit: lineItemsTable.materialsUnit,
        materialsCostPerUnit: lineItemsTable.materialsCostPerUnit,
        materialsTotal: lineItemsTable.materialsTotal,
        constructionMaterialsPurchaserType: lineItemsTable.constructionMaterialsPurchaserType,
        constructionMaterialsPurchasedBy: lineItemsTable.constructionMaterialsPurchasedBy,
        designMaterialsQuantity: lineItemsTable.designMaterialsQuantity,
        designMaterialsUnit: lineItemsTable.designMaterialsUnit,
        designMaterialsCostPerUnit: lineItemsTable.designMaterialsCostPerUnit,
        designMaterialsTotal: lineItemsTable.designMaterialsTotal,
        designMaterialsPurchaserType: lineItemsTable.designMaterialsPurchaserType,
        designMaterialsPurchasedBy: lineItemsTable.designMaterialsPurchasedBy,
        assignedToUserId: lineItemsTable.assignedToUserId,
        laborAssignedToUserId: lineItemsTable.laborAssignedToUserId,
        assignedToUserName: usersTable.name,
        placeholderName: lineItemsTable.placeholderName,
        wasMissingFromSow: lineItemsTable.wasMissingFromSow,
        postSowAddition: lineItemsTable.postSowAddition,
        postSowReason: lineItemsTable.postSowReason,
        addedByUserId: lineItemsTable.addedByUserId,
        createdAt: lineItemsTable.createdAt,
      })
      .from(lineItemsTable)
      .leftJoin(usersTable, eq(usersTable.id, lineItemsTable.assignedToUserId))
      .where(eq(lineItemsTable.id, lineItem.id));

    res.status(201).json(full);
  }
);

// PATCH /api/jobs/:id/line-items/bulk-assign — bulk assign multiple leaf items (pm/owner only)
router.patch(
  "/:id/line-items/bulk-assign",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const jobId = parseInt(req.params.id);
    const { lineItemIds, assignedToUserId, placeholderName } = req.body;

    if (!Array.isArray(lineItemIds) || lineItemIds.length === 0) {
      res.status(400).json({ error: "lineItemIds must be a non-empty array" });
      return;
    }

    if (!assignedToUserId && !placeholderName) {
      res.status(400).json({ error: "Either assignedToUserId or placeholderName is required" });
      return;
    }

    if (assignedToUserId && placeholderName) {
      res.status(400).json({ error: "Cannot set both assignedToUserId and placeholderName" });
      return;
    }

    const ids = lineItemIds.map((id: unknown) => parseInt(String(id))).filter((id: number) => !isNaN(id));

    await db
      .update(lineItemsTable)
      .set({
        assignedToUserId: assignedToUserId ? parseInt(String(assignedToUserId)) : null,
        placeholderName: placeholderName || null,
      })
      .where(and(inArray(lineItemsTable.id, ids), eq(lineItemsTable.jobId, jobId)));

    // Ensure job assignment exists for the contractor
    if (assignedToUserId) {
      const userId = parseInt(String(assignedToUserId));
      const existing = await db
        .select()
        .from(jobAssignmentsTable)
        .where(and(eq(jobAssignmentsTable.jobId, jobId), eq(jobAssignmentsTable.userId, userId)));

      if (existing.length === 0) {
        await db.insert(jobAssignmentsTable).values({ jobId, userId });
      }
    }

    await db.insert(auditLogTable).values({
      userId: req.user!.id,
      action: `bulk_assign: ${ids.length} items → ${assignedToUserId ? `user:${assignedToUserId}` : placeholderName}`,
      recordType: "job",
      recordId: jobId,
    });

    res.json({ updated: ids.length });
  }
);

// POST /api/jobs/:id/line-items/import — CSV import (pm/owner only)
router.post(
  "/:id/line-items/import",
  authenticateToken,
  requireRole("pm", "owner"),
  upload.single("file"),
  async (req, res) => {
    const jobId = parseInt(req.params.id);

    if (!req.file) {
      res.status(400).json({ error: "No file uploaded" });
      return;
    }

    const csvText = req.file.buffer.toString("utf-8");

    let records: any[];
    try {
      records = parse(csvText, {
        columns: true,
        skip_empty_lines: true,
        trim: true,
      });
    } catch {
      res.status(400).json({ error: "Invalid CSV format" });
      return;
    }

    // Fetch all users for matching by name
    const allUsers = await db.select().from(usersTable);

    let imported = 0;
    let assigned = 0;
    let placeholder = 0;

    for (const row of records) {
      const trade = row.trade || row.Trade;
      const description = row.description || row.Description;
      const quantity = parseFloat(row.quantity || row.Quantity || "1");
      const unit = row.unit || row.Unit || "lot";
      const pricePerUnit = parseFloat(row.price_per_unit || row.PricePerUnit || "0");
      const contractorName = row.assigned_contractor_name || row.AssignedContractorName || "";

      if (!trade || !description || isNaN(quantity) || isNaN(pricePerUnit)) {
        continue;
      }

      const total = (quantity * pricePerUnit).toFixed(2);

      // Try to match contractor by name (exact match)
      const matchedUser = allUsers.find(
        (u) =>
          u.role === "contractor" &&
          u.name.toLowerCase() === contractorName.toLowerCase()
      );

      const assignedToUserId = matchedUser ? matchedUser.id : null;
      const placeholderName = !matchedUser && contractorName ? contractorName : null;

      await db.insert(lineItemsTable).values({
        jobId,
        trade,
        description,
        quantity: quantity.toString(),
        unit,
        pricePerUnit: pricePerUnit.toString(),
        totalBudgeted: total,
        assignedToUserId,
        placeholderName,
      });

      // Create job assignment if matched
      if (assignedToUserId) {
        const existing = await db
          .select()
          .from(jobAssignmentsTable)
          .where(eq(jobAssignmentsTable.userId, assignedToUserId));
        const alreadyForThisJob = existing.some((a) => a.jobId === jobId);
        if (!alreadyForThisJob) {
          await db
            .insert(jobAssignmentsTable)
            .values({ jobId, userId: assignedToUserId });
        }
        assigned++;
      } else {
        placeholder++;
      }

      imported++;
    }

    res.json({ imported, assigned, placeholder });
  }
);

// POST /api/jobs/:id/load-template
router.post(
  "/:id/load-template",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const jobId = parseInt(req.params.id);
    if (isNaN(jobId)) { res.status(400).json({ error: "Invalid job id" }); return; }

    const { template_id, mode } = req.body as { template_id?: number; mode?: "add" | "replace" };
    if (!template_id || isNaN(template_id)) {
      res.status(400).json({ error: "template_id is required" });
      return;
    }
    if (mode !== "add" && mode !== "replace") {
      res.status(400).json({ error: "mode must be 'add' or 'replace'" });
      return;
    }

    const [job] = await db.select().from(jobsTable).where(eq(jobsTable.id, jobId)).limit(1);
    if (!job) { res.status(404).json({ error: "Job not found" }); return; }

    const [template] = await db.select().from(sowTemplatesTable).where(eq(sowTemplatesTable.id, template_id)).limit(1);
    if (!template) { res.status(404).json({ error: "Template not found" }); return; }

    const templateItems = await db
      .select()
      .from(sowTemplateLineItemsTable)
      .where(eq(sowTemplateLineItemsTable.templateId, template_id))
      .orderBy(sowTemplateLineItemsTable.displayOrder, sowTemplateLineItemsTable.id);

    if (mode === "replace") {
      await db.delete(lineItemsTable).where(eq(lineItemsTable.jobId, jobId));
    }

    const isPostSow = job.status === "active" || job.status === "complete";
    const postSowReason = `Loaded from template: ${template.name}`;

    const parents = templateItems.filter((i) => i.isParent);
    const children = templateItems.filter((i) => !i.isParent);

    let parentsCreated = 0;
    let childrenCreated = 0;

    const parentIdMap = new Map<number, number>();

    for (const parent of parents) {
      const [created] = await db
        .insert(lineItemsTable)
        .values({
          jobId,
          parentLineItemId: null,
          isGroup: true,
          trade: parent.trade,
          description: parent.description || "",
          quantity: "1",
          unit: "lot",
          pricePerUnit: "0",
          totalBudgeted: "0",
          assignedToUserId: null,
          placeholderName: null,
          wasMissingFromSow: isPostSow,
          postSowAddition: isPostSow,
          postSowReason: isPostSow ? postSowReason : null,
        })
        .returning();
      parentIdMap.set(parent.id, created.id);
      parentsCreated++;
    }

    for (const child of children) {
      const realParentId = child.parentId !== null ? parentIdMap.get(child.parentId) : null;
      const qty = child.quantity ?? "1";
      const ppu = child.pricePerUnit ?? "0";
      const laborTotal = parseFloat(qty) * parseFloat(ppu);

      const matQty = child.materialsQuantity != null ? parseFloat(child.materialsQuantity) : null;
      const matCpu = child.materialsCostPerUnit != null ? parseFloat(child.materialsCostPerUnit) : null;
      const matTotal = matQty !== null && matCpu !== null ? matQty * matCpu : 0;
      const total = (laborTotal + matTotal).toFixed(2);

      await db.insert(lineItemsTable).values({
        jobId,
        parentLineItemId: realParentId ?? null,
        isGroup: false,
        trade: child.trade,
        description: child.description || "",
        quantity: qty,
        unit: child.unit ?? "lot",
        pricePerUnit: ppu,
        totalBudgeted: total,
        materialsQuantity: matQty !== null ? matQty.toString() : null,
        materialsUnit: child.materialsUnit ?? null,
        materialsCostPerUnit: matCpu !== null ? matCpu.toString() : null,
        materialsTotal: matQty !== null && matCpu !== null ? matTotal.toFixed(2) : null,
        assignedToUserId: null,
        placeholderName: "TBD",
        wasMissingFromSow: isPostSow,
        postSowAddition: isPostSow,
        postSowReason: isPostSow ? postSowReason : null,
      });
      childrenCreated++;
    }

    res.json({ parentsCreated, childrenCreated, templateName: template.name });
  }
);

// PATCH /api/jobs/:id/details — update sqft + renovationType (pm/owner only)
router.patch(
  "/:id/details",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid job id" }); return; }

    const { sqft, renovationType } = req.body;

    const [job] = await db.select().from(jobsTable).where(eq(jobsTable.id, id)).limit(1);
    if (!job) { res.status(404).json({ error: "Job not found" }); return; }

    const sqftVal = sqft != null ? parseInt(String(sqft)) : null;
    if (sqftVal !== null && (isNaN(sqftVal) || sqftVal <= 0)) {
      res.status(400).json({ error: "sqft must be a positive integer" });
      return;
    }

    const updateData: { sqft?: number | null; renovationType?: string | null } = {};
    if (sqft !== undefined) updateData.sqft = sqftVal;
    if (renovationType !== undefined) updateData.renovationType = renovationType?.trim() || null;

    const [updated] = await db.update(jobsTable).set(updateData).where(eq(jobsTable.id, id)).returning();
    res.json(updated);
  }
);

// POST /api/jobs/:id/calculate-cost-per-sqft — calculate and store (pm/owner only)
router.post(
  "/:id/calculate-cost-per-sqft",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid job id" }); return; }

    const [job] = await db.select().from(jobsTable).where(eq(jobsTable.id, id)).limit(1);
    if (!job) { res.status(404).json({ error: "Job not found" }); return; }
    if (!job.sqft || job.sqft <= 0) {
      res.status(400).json({ error: "Job must have sqft set before calculating cost per sqft" });
      return;
    }

    const allItems = await db
      .select({
        id: lineItemsTable.id,
        totalBudgeted: lineItemsTable.totalBudgeted,
        materialsTotal: lineItemsTable.materialsTotal,
        designMaterialsTotal: lineItemsTable.designMaterialsTotal,
        parentLineItemId: lineItemsTable.parentLineItemId,
      })
      .from(lineItemsTable)
      .where(eq(lineItemsTable.jobId, id));

    const parentIds = new Set<number>(
      allItems
        .filter((li) => li.parentLineItemId !== null)
        .map((li) => li.parentLineItemId as number)
    );

    const approvedCOTotal = await db
      .select({ total: sql<string>`coalesce(sum(${changeOrdersTable.amountRequested}::numeric), 0)` })
      .from(changeOrdersTable)
      .where(and(eq(changeOrdersTable.jobId, id), eq(changeOrdersTable.status, "approved")));

    const coAmount = parseFloat(approvedCOTotal[0]?.total || "0");

    const leafItems = allItems.filter(li => !parentIds.has(li.id));

    let laborTotal = 0;
    let constMatTotal = 0;
    let designMatTotal = 0;

    for (const item of leafItems) {
      laborTotal += parseFloat(item.totalBudgeted || "0");
      constMatTotal += parseFloat(item.materialsTotal || "0");
      designMatTotal += parseFloat(item.designMaterialsTotal || "0");
    }

    const trueTotalCost = laborTotal + constMatTotal + designMatTotal + coAmount;
    const sqft = job.sqft;

    const record = {
      jobId: id,
      sqft,
      renovationType: job.renovationType,
      totalLaborCost: laborTotal.toFixed(2),
      totalConstructionMaterials: constMatTotal.toFixed(2),
      totalDesignMaterials: designMatTotal.toFixed(2),
      trueTotalCost: trueTotalCost.toFixed(2),
      laborCostPerSqft: (laborTotal / sqft).toFixed(2),
      constructionMaterialsPerSqft: (constMatTotal / sqft).toFixed(2),
      designMaterialsPerSqft: (designMatTotal / sqft).toFixed(2),
      trueTotalCostPerSqft: (trueTotalCost / sqft).toFixed(2),
    };

    const [saved] = await db.insert(jobCostPerSqftTable).values(record).returning();
    res.json(saved);
  }
);

// GET /api/jobs/:id/milestones — get milestone date history for a job
router.get(
  "/:id/milestones",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid job id" }); return; }

    const milestones = await db
      .select({
        id: jobMilestoneDatesTable.id,
        stage: jobMilestoneDatesTable.stage,
        dateRecorded: jobMilestoneDatesTable.dateRecorded,
        recordedByUserId: jobMilestoneDatesTable.recordedByUserId,
        recordedByName: usersTable.name,
        createdAt: jobMilestoneDatesTable.createdAt,
      })
      .from(jobMilestoneDatesTable)
      .leftJoin(usersTable, eq(usersTable.id, jobMilestoneDatesTable.recordedByUserId))
      .where(eq(jobMilestoneDatesTable.jobId, id))
      .orderBy(jobMilestoneDatesTable.dateRecorded);

    res.json(milestones);
  }
);

// GET /api/jobs/:id/line-items/public — no auth, parent line items for vendor form
router.get("/:id/line-items/public", async (req, res) => {
  const jobId = parseInt(req.params.id);
  if (isNaN(jobId)) {
    res.status(400).json({ error: "Invalid job id" });
    return;
  }

  const parents = await db
    .select({ id: lineItemsTable.id, trade: lineItemsTable.trade })
    .from(lineItemsTable)
    .where(and(eq(lineItemsTable.jobId, jobId), sql`${lineItemsTable.parentLineItemId} is null`))
    .orderBy(lineItemsTable.trade);

  res.json(parents);
});

export default router;
