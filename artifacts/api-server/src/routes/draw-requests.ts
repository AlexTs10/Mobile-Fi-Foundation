import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  drawRequestsTable,
  drawRequestLineItemsTable,
  lineItemsTable,
  changeOrdersTable,
  jobsTable,
  usersTable,
  auditLogTable,
} from "@workspace/db/schema";
import { eq, and, inArray, sql } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

interface RejectBody {
  reason?: string;
}

interface OverrideBody {
  status: "pending" | "approved" | "rejected" | "paid";
}

const router: IRouter = Router();

interface DrawRequestLineItemInput {
  lineItemId: string | number;
  amountRequested: string | number;
  contractorStartDate?: string;
  contractorEndDate?: string;
}

interface DrawRequestBody {
  jobId: string | number;
  workCompletedDescription: string;
  lineItems: DrawRequestLineItemInput[];
}

// TODO: ASANA INTEGRATION — createAsanaDrawTask()
// When ready, replace console.log with a real Asana API call.
// Payload should include: project address, contractor name/company, work description,
// total amount, line item breakdown, and ACH info if first_payment_pending = true.
function createAsanaDrawTask(payload: Record<string, unknown>) {
  console.log("TODO: ASANA INTEGRATION — createAsanaDrawTask()", JSON.stringify(payload, null, 2));
}

async function computeLineItemBudget(lineItemId: number, totalBudgeted: string) {
  const [coRow] = await db
    .select({ total: sql<string>`coalesce(sum(${changeOrdersTable.amountRequested}::numeric), 0)` })
    .from(changeOrdersTable)
    .where(and(
      eq(changeOrdersTable.lineItemId, lineItemId),
      eq(changeOrdersTable.status, "approved")
    ));

  const approvedCOTotal = parseFloat(coRow?.total || "0");
  const totalAuthorized = parseFloat(totalBudgeted) + approvedCOTotal;

  const [drawnRow] = await db
    .select({ total: sql<string>`coalesce(sum(${drawRequestLineItemsTable.dollarAmount}::numeric), 0)` })
    .from(drawRequestLineItemsTable)
    .innerJoin(drawRequestsTable, eq(drawRequestsTable.id, drawRequestLineItemsTable.drawRequestId))
    .where(and(
      eq(drawRequestLineItemsTable.lineItemId, lineItemId),
      inArray(drawRequestsTable.status, ["approved", "paid"])
    ));

  const totalDrawn = parseFloat(drawnRow?.total || "0");

  return { approvedCOTotal, totalAuthorized, totalDrawn };
}

// POST /api/draw-requests — contractor only
router.post(
  "/",
  authenticateToken,
  requireRole("contractor"),
  async (req, res) => {
    const user = req.user!;
    const body: DrawRequestBody = req.body;
    const { jobId, workCompletedDescription, lineItems } = body;

    if (!jobId || !workCompletedDescription || !Array.isArray(lineItems) || lineItems.length === 0) {
      res.status(400).json({ error: "jobId, workCompletedDescription, and lineItems are required" });
      return;
    }

    const lineItemIds = lineItems.map((li) => parseInt(String(li.lineItemId)));

    const dbLineItems = await db
      .select()
      .from(lineItemsTable)
      .where(and(
        inArray(lineItemsTable.id, lineItemIds),
        eq(lineItemsTable.assignedToUserId, user.id),
        eq(lineItemsTable.jobId, parseInt(String(jobId)))
      ));

    if (dbLineItems.length !== lineItemIds.length) {
      res.status(403).json({ error: "One or more line items not found or not assigned to you" });
      return;
    }

    // Reject if any submitted line item is a parent (has children) — only leaf items can be drawn against
    for (const dbLi of dbLineItems) {
      const [child] = await db
        .select({ id: lineItemsTable.id })
        .from(lineItemsTable)
        .where(eq(lineItemsTable.parentLineItemId, dbLi.id))
        .limit(1);

      if (child) {
        res.status(400).json({
          error: `Line item "${dbLi.trade}" is a category with sub-items and cannot be drawn against directly`,
        });
        return;
      }
    }

    const processedItems: {
      lineItemId: number;
      percentRequested: number;
      dollarAmount: number;
      trade: string;
      description: string;
      contractorStartDate: string | null;
      contractorEndDate: string | null;
    }[] = [];

    for (const li of lineItems) {
      const lineItemId = parseInt(String(li.lineItemId));
      const amountRequested = parseFloat(String(li.amountRequested));

      if (isNaN(amountRequested) || amountRequested <= 0) continue;

      if (!li.contractorStartDate || !li.contractorEndDate) {
        const dbItem = dbLineItems.find(i => i.id === lineItemId)!;
        res.status(400).json({
          error: `contractor_start_date and contractor_end_date are required for line item "${dbItem.trade}"`,
        });
        return;
      }

      const dbItem = dbLineItems.find(i => i.id === lineItemId)!;
      // Contractors draw against the labor portion only (quantity × pricePerUnit),
      // not the full totalBudgeted which includes materials handled by Neumann Homes.
      const laborBudgeted = (parseFloat(dbItem.quantity) * parseFloat(dbItem.pricePerUnit)).toFixed(2);
      const { totalAuthorized, totalDrawn } = await computeLineItemBudget(lineItemId, laborBudgeted);

      const remaining = totalAuthorized - totalDrawn;

      if (amountRequested > remaining + 0.01) {
        res.status(400).json({
          error: `Line item "${dbItem.trade}" amount exceeds available balance of $${remaining.toFixed(2)}.`
        });
        return;
      }

      const dollarAmount = parseFloat(Math.min(amountRequested, remaining).toFixed(2));
      const percentRequested = totalAuthorized > 0 ? parseFloat((dollarAmount / totalAuthorized * 100).toFixed(4)) : 0;

      processedItems.push({
        lineItemId,
        percentRequested,
        dollarAmount,
        trade: dbItem.trade,
        description: dbItem.description,
        contractorStartDate: li.contractorStartDate,
        contractorEndDate: li.contractorEndDate,
      });
    }

    if (processedItems.length === 0) {
      res.status(400).json({ error: "At least one line item must have an amount greater than zero" });
      return;
    }

    const totalAmount = processedItems.reduce((sum, li) => sum + li.dollarAmount, 0);

    const [job] = await db
      .select()
      .from(jobsTable)
      .where(eq(jobsTable.id, parseInt(String(jobId))))
      .limit(1);

    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const [contractor] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.id, user.id))
      .limit(1);

    const [drawRequest] = await db
      .insert(drawRequestsTable)
      .values({
        jobId: parseInt(String(jobId)),
        submittedByUserId: user.id,
        status: "pending",
        workCompletedDescription,
        totalAmount: totalAmount.toFixed(2),
        firstPaymentAchAttached: contractor.firstPaymentPending,
      })
      .returning();

    await db.insert(drawRequestLineItemsTable).values(
      processedItems.map(li => ({
        drawRequestId: drawRequest.id,
        lineItemId: li.lineItemId,
        percentRequested: li.percentRequested.toString(),
        dollarAmount: li.dollarAmount.toFixed(2),
        contractorStartDate: li.contractorStartDate,
        contractorEndDate: li.contractorEndDate,
      }))
    );

    createAsanaDrawTask({
      projectAddress: job.address,
      contractorName: contractor.name,
      contractorCompany: contractor.companyName,
      workCompletedDescription,
      totalAmountRequesting: totalAmount,
      lineItems: processedItems.map(li => ({
        trade: li.trade,
        percentRequested: li.percentRequested,
        dollarAmount: li.dollarAmount,
      })),
      ...(contractor.firstPaymentPending ? {
        achRouting: contractor.achRouting,
        achAccount: contractor.achAccount,
        achAccountType: contractor.achAccountType,
      } : {}),
    });

    res.status(201).json({
      ...drawRequest,
      jobAddress: job.address,
      lineItems: processedItems.map(li => ({
        lineItemId: li.lineItemId,
        trade: li.trade,
        description: li.description,
        percentRequested: li.percentRequested,
        dollarAmount: li.dollarAmount,
      })),
    });
  }
);

// GET /api/draw-requests — contractor sees own; pm/ops/owner sees all
router.get("/", authenticateToken, async (req, res) => {
  const user = req.user!;

  const query = db
    .select({
      id: drawRequestsTable.id,
      jobId: drawRequestsTable.jobId,
      jobAddress: jobsTable.address,
      submittedByUserId: drawRequestsTable.submittedByUserId,
      contractorName: usersTable.name,
      contractorCompany: usersTable.companyName,
      contractorLegalName: usersTable.legalName,
      status: drawRequestsTable.status,
      totalAmount: drawRequestsTable.totalAmount,
      workCompletedDescription: drawRequestsTable.workCompletedDescription,
      firstPaymentAchAttached: drawRequestsTable.firstPaymentAchAttached,
      createdAt: drawRequestsTable.createdAt,
    })
    .from(drawRequestsTable)
    .innerJoin(jobsTable, eq(jobsTable.id, drawRequestsTable.jobId))
    .innerJoin(usersTable, eq(usersTable.id, drawRequestsTable.submittedByUserId))
    .orderBy(drawRequestsTable.createdAt);

  const drawRequests = user.role === "contractor"
    ? await query.where(eq(drawRequestsTable.submittedByUserId, user.id))
    : await query;

  if (drawRequests.length === 0) {
    res.json([]);
    return;
  }

  const drawRequestIds = drawRequests.map(dr => dr.id);

  const drLineItems = await db
    .select({
      drawRequestId: drawRequestLineItemsTable.drawRequestId,
      lineItemId: drawRequestLineItemsTable.lineItemId,
      trade: lineItemsTable.trade,
      description: lineItemsTable.description,
      percentRequested: drawRequestLineItemsTable.percentRequested,
      dollarAmount: drawRequestLineItemsTable.dollarAmount,
      approvedAmount: drawRequestLineItemsTable.approvedAmount,
      approvalStatus: drawRequestLineItemsTable.approvalStatus,
      approvalReason: drawRequestLineItemsTable.approvalReason,
    })
    .from(drawRequestLineItemsTable)
    .innerJoin(lineItemsTable, eq(lineItemsTable.id, drawRequestLineItemsTable.lineItemId))
    .where(inArray(drawRequestLineItemsTable.drawRequestId, drawRequestIds));

  const result = drawRequests.map(dr => ({
    ...dr,
    lineItems: drLineItems.filter(li => li.drawRequestId === dr.id),
  }));

  res.json(result);
});

// GET /api/draw-requests/:id — full detail
router.get("/:id", authenticateToken, async (req, res) => {
  const drawRequestId = parseInt(req.params.id);
  const user = req.user!;

  const [drawRequest] = await db
    .select({
      id: drawRequestsTable.id,
      jobId: drawRequestsTable.jobId,
      jobAddress: jobsTable.address,
      submittedByUserId: drawRequestsTable.submittedByUserId,
      contractorName: usersTable.name,
      contractorCompany: usersTable.companyName,
      contractorLegalName: usersTable.legalName,
      status: drawRequestsTable.status,
      totalAmount: drawRequestsTable.totalAmount,
      workCompletedDescription: drawRequestsTable.workCompletedDescription,
      firstPaymentAchAttached: drawRequestsTable.firstPaymentAchAttached,
      createdAt: drawRequestsTable.createdAt,
    })
    .from(drawRequestsTable)
    .innerJoin(jobsTable, eq(jobsTable.id, drawRequestsTable.jobId))
    .innerJoin(usersTable, eq(usersTable.id, drawRequestsTable.submittedByUserId))
    .where(eq(drawRequestsTable.id, drawRequestId))
    .limit(1);

  if (!drawRequest) {
    res.status(404).json({ error: "Draw request not found" });
    return;
  }

  if (user.role === "contractor" && drawRequest.submittedByUserId !== user.id) {
    res.status(403).json({ error: "Access denied" });
    return;
  }

  const lineItems = await db
    .select({
      id: drawRequestLineItemsTable.id,
      lineItemId: drawRequestLineItemsTable.lineItemId,
      trade: lineItemsTable.trade,
      description: lineItemsTable.description,
      percentRequested: drawRequestLineItemsTable.percentRequested,
      dollarAmount: drawRequestLineItemsTable.dollarAmount,
      approvedAmount: drawRequestLineItemsTable.approvedAmount,
      approvalStatus: drawRequestLineItemsTable.approvalStatus,
      approvalReason: drawRequestLineItemsTable.approvalReason,
      contractorStartDate: drawRequestLineItemsTable.contractorStartDate,
      contractorEndDate: drawRequestLineItemsTable.contractorEndDate,
      verifiedStartDate: drawRequestLineItemsTable.verifiedStartDate,
      verifiedEndDate: drawRequestLineItemsTable.verifiedEndDate,
      datesVerifiedBy: drawRequestLineItemsTable.datesVerifiedBy,
      datesVerifiedAt: drawRequestLineItemsTable.datesVerifiedAt,
    })
    .from(drawRequestLineItemsTable)
    .innerJoin(lineItemsTable, eq(lineItemsTable.id, drawRequestLineItemsTable.lineItemId))
    .where(eq(drawRequestLineItemsTable.drawRequestId, drawRequestId));

  res.json({ ...drawRequest, lineItems });
});

interface EditApprovalLineItemInput {
  lineItemId: number;
  approvalStatus: "approved" | "partial" | "denied";
  approvedAmount: number;
  approvalReason?: string;
  verifiedStartDate?: string;
  verifiedEndDate?: string;
}

interface EditApprovalBody {
  lineItems: EditApprovalLineItemInput[];
}

// PATCH /api/draw-requests/:id/edit-approval — pm, ops, owner
// Allows per-line-item approval: full, partial, or denied with optional reason
router.patch(
  "/:id/edit-approval",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid draw request id" }); return; }
    const user = req.user!;
    const body: EditApprovalBody = req.body;

    if (!body.lineItems || !Array.isArray(body.lineItems) || body.lineItems.length === 0) {
      res.status(400).json({ error: "lineItems array is required" });
      return;
    }

    const [dr] = await db
      .select()
      .from(drawRequestsTable)
      .where(eq(drawRequestsTable.id, id))
      .limit(1);

    if (!dr) {
      res.status(404).json({ error: "Draw request not found" });
      return;
    }

    if (dr.status !== "pending") {
      res.status(400).json({ error: "Only pending draw requests can be edited for approval" });
      return;
    }

    // Validate each line item: partial/denied need a reason
    for (const li of body.lineItems) {
      if (!["approved", "partial", "denied"].includes(li.approvalStatus)) {
        res.status(400).json({ error: `Invalid approvalStatus: ${li.approvalStatus}` });
        return;
      }
      if ((li.approvalStatus === "partial" || li.approvalStatus === "denied") && !li.approvalReason?.trim()) {
        res.status(400).json({ error: `A reason is required for partial or denied line items` });
        return;
      }
      if (li.approvalStatus === "denied" && li.approvedAmount !== 0) {
        res.status(400).json({ error: `Denied line items must have approvedAmount of 0` });
        return;
      }
      if (li.approvedAmount < 0) {
        res.status(400).json({ error: `approvedAmount cannot be negative` });
        return;
      }
    }

    // Fetch all line items that belong to this draw request
    const existingLineItems = await db
      .select()
      .from(drawRequestLineItemsTable)
      .where(eq(drawRequestLineItemsTable.drawRequestId, id));

    const existingLineItemIds = new Set(existingLineItems.map(li => li.lineItemId));

    for (const li of body.lineItems) {
      if (!existingLineItemIds.has(li.lineItemId)) {
        res.status(400).json({ error: `Line item ${li.lineItemId} does not belong to this draw request` });
        return;
      }
    }

    // Validate each approved/partial amount against the authorized budget
    // Use labor budget only (quantity × pricePerUnit) — materials are not contractor-drawable.
    const lineItemDbRows = await db
      .select({
        id: lineItemsTable.id,
        trade: lineItemsTable.trade,
        quantity: lineItemsTable.quantity,
        pricePerUnit: lineItemsTable.pricePerUnit,
      })
      .from(lineItemsTable)
      .where(inArray(lineItemsTable.id, body.lineItems.map((li) => li.lineItemId)));
    const lineItemDbMap = new Map(lineItemDbRows.map((r) => [r.id, r]));

    for (const li of body.lineItems) {
      if (li.approvalStatus === "denied") continue;
      const dbItem = lineItemDbMap.get(li.lineItemId);
      if (!dbItem) continue;
      const laborBudgeted = (parseFloat(dbItem.quantity) * parseFloat(dbItem.pricePerUnit)).toFixed(2);
      const { totalAuthorized, totalDrawn } = await computeLineItemBudget(li.lineItemId, laborBudgeted);
      const remaining = totalAuthorized - totalDrawn;
      // Allow a tiny epsilon for floating-point rounding
      if (li.approvedAmount > remaining + 0.005) {
        res.status(400).json({
          error: `Approved amount of $${li.approvedAmount.toFixed(2)} for "${dbItem.trade}" exceeds the available balance of $${remaining.toFixed(2)}.`,
        });
        return;
      }
    }

    // Build a map of all requested lineItemIds for quick lookup
    const approvalMap = new Map(body.lineItems.map(li => [li.lineItemId, li]));

    const updated = await db.transaction(async (tx) => {
      const now = new Date();
      // Update each draw request line item
      for (const existing of existingLineItems) {
        const approval = approvalMap.get(existing.lineItemId);
        if (approval) {
          await tx
            .update(drawRequestLineItemsTable)
            .set({
              approvedAmount: approval.approvedAmount.toFixed(2),
              approvalStatus: approval.approvalStatus,
              approvalReason: approval.approvalReason?.trim() || null,
              dollarAmount: approval.approvedAmount.toFixed(2),
              verifiedStartDate: approval.verifiedStartDate || null,
              verifiedEndDate: approval.verifiedEndDate || null,
              datesVerifiedBy: (approval.verifiedStartDate || approval.verifiedEndDate) ? user.id : null,
              datesVerifiedAt: (approval.verifiedStartDate || approval.verifiedEndDate) ? now : null,
            })
            .where(eq(drawRequestLineItemsTable.id, existing.id));
        }
      }

      // Recalculate total as sum of all approvedAmounts
      const newTotal = body.lineItems.reduce((sum, li) => sum + li.approvedAmount, 0);

      const [row] = await tx
        .update(drawRequestsTable)
        .set({
          status: "approved",
          totalAmount: newTotal.toFixed(2),
        })
        .where(eq(drawRequestsTable.id, id))
        .returning();

      await tx.insert(auditLogTable).values({
        userId: user.id,
        action: "draw_request_partial_approved",
        recordType: "draw_request",
        recordId: id,
      });

      return row;
    });

    res.json(updated);
  }
);

// PATCH /api/draw-requests/:id/approve — pm, ops, owner
router.patch(
  "/:id/approve",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid draw request id" }); return; }
    const user = req.user!;

    const [dr] = await db
      .select()
      .from(drawRequestsTable)
      .where(eq(drawRequestsTable.id, id))
      .limit(1);

    if (!dr) {
      res.status(404).json({ error: "Draw request not found" });
      return;
    }

    if (dr.status !== "pending") {
      res.status(400).json({ error: "Only pending draw requests can be approved" });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(drawRequestsTable)
        .set({ status: "approved" })
        .where(eq(drawRequestsTable.id, id))
        .returning();
      await tx.insert(auditLogTable).values({
        userId: user.id,
        action: "draw_request_approved",
        recordType: "draw_request",
        recordId: id,
      });
      return row;
    });

    res.json(updated);
  }
);

// PATCH /api/draw-requests/:id/reject — pm, ops, owner
router.patch(
  "/:id/reject",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid draw request id" }); return; }
    const user = req.user!;
    const body: RejectBody = req.body;
    const reason = body.reason?.trim() || null;

    const [dr] = await db
      .select()
      .from(drawRequestsTable)
      .where(eq(drawRequestsTable.id, id))
      .limit(1);

    if (!dr) {
      res.status(404).json({ error: "Draw request not found" });
      return;
    }

    if (dr.status !== "pending") {
      res.status(400).json({ error: "Only pending draw requests can be rejected" });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(drawRequestsTable)
        .set({ status: "rejected" })
        .where(eq(drawRequestsTable.id, id))
        .returning();
      await tx.insert(auditLogTable).values({
        userId: user.id,
        action: reason ? `draw_request_rejected: ${reason}` : "draw_request_rejected",
        recordType: "draw_request",
        recordId: id,
      });
      return row;
    });

    res.json({ ...updated, reason });
  }
);

// PATCH /api/draw-requests/:id/paid — owner only
router.patch(
  "/:id/paid",
  authenticateToken,
  requireRole("owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid draw request id" }); return; }
    const user = req.user!;

    const [dr] = await db
      .select()
      .from(drawRequestsTable)
      .where(eq(drawRequestsTable.id, id))
      .limit(1);

    if (!dr) {
      res.status(404).json({ error: "Draw request not found" });
      return;
    }

    if (dr.status !== "approved") {
      res.status(400).json({ error: "Only approved draw requests can be marked as paid" });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(drawRequestsTable)
        .set({ status: "paid" })
        .where(eq(drawRequestsTable.id, id))
        .returning();

      const [contractor] = await tx
        .select({ firstPaymentPending: usersTable.firstPaymentPending })
        .from(usersTable)
        .where(eq(usersTable.id, dr.submittedByUserId))
        .limit(1);

      if (contractor?.firstPaymentPending) {
        await tx
          .update(usersTable)
          .set({ firstPaymentPending: false })
          .where(eq(usersTable.id, dr.submittedByUserId));
      }

      await tx.insert(auditLogTable).values({
        userId: user.id,
        action: "draw_request_paid",
        recordType: "draw_request",
        recordId: id,
      });

      return row;
    });

    res.json(updated);
  }
);

// PATCH /api/draw-requests/:id/override — owner only
router.patch(
  "/:id/override",
  authenticateToken,
  requireRole("owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid draw request id" });
      return;
    }
    const user = req.user!;
    const body: OverrideBody = req.body;

    if (!body.status || !["pending", "approved", "rejected", "paid"].includes(body.status)) {
      res.status(400).json({ error: "status must be pending, approved, rejected, or paid" });
      return;
    }

    const [dr] = await db
      .select()
      .from(drawRequestsTable)
      .where(eq(drawRequestsTable.id, id))
      .limit(1);

    if (!dr) {
      res.status(404).json({ error: "Draw request not found" });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(drawRequestsTable)
        .set({ status: body.status })
        .where(eq(drawRequestsTable.id, id))
        .returning();

      // If overriding to paid, also clear the contractor's firstPaymentPending
      if (body.status === "paid") {
        const [contractor] = await tx
          .select({ firstPaymentPending: usersTable.firstPaymentPending })
          .from(usersTable)
          .where(eq(usersTable.id, dr.submittedByUserId))
          .limit(1);

        if (contractor?.firstPaymentPending) {
          await tx
            .update(usersTable)
            .set({ firstPaymentPending: false })
            .where(eq(usersTable.id, dr.submittedByUserId));
        }
      }

      await tx.insert(auditLogTable).values({
        userId: user.id,
        action: `draw_request_overridden: ${dr.status} -> ${body.status}`,
        recordType: "draw_request",
        recordId: id,
      });

      return row;
    });

    res.json(updated);
  }
);

// DELETE /api/draw-requests/:id — pm/ops/owner only (admin delete)
router.delete("/:id", authenticateToken, requireRole("pm", "ops", "owner"), async (req, res) => {
  const id = parseInt(req.params.id);
  const user = req.user!;

  const [drawRequest] = await db
    .select()
    .from(drawRequestsTable)
    .where(eq(drawRequestsTable.id, id))
    .limit(1);

  if (!drawRequest) {
    res.status(404).json({ error: "Draw request not found" });
    return;
  }

  // Delete associated line items first
  await db.delete(drawRequestLineItemsTable).where(eq(drawRequestLineItemsTable.drawRequestId, id));

  // Delete the draw request
  await db.delete(drawRequestsTable).where(eq(drawRequestsTable.id, id));

  // Log the deletion
  await db.insert(auditLogTable).values({
    userId: user.id,
    action: "draw_request_deleted",
    recordType: "draw_request",
    recordId: id,
  });

  res.json({ success: true, message: "Draw request deleted" });
});

export default router;
