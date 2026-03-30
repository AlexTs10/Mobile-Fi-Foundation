import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  changeOrdersTable,
  lineItemsTable,
  jobsTable,
  jobAssignmentsTable,
  usersTable,
  auditLogTable,
  jobMilestoneDatesTable,
} from "@workspace/db/schema";
import { eq, and, sql, ne } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

interface ChangeOrderCreateBody {
  jobId: string | number;
  lineItemId: string | number;
  trade: string;
  amountRequested: string | number;
  description: string;
}

const ROOT_CAUSE_CATEGORIES = [
  "design_change",
  "unforeseen_conditions",
  "owner_request",
  "contractor_error",
  "permitting",
  "material_escalation",
  "scope_gap",
  "other",
] as const;

interface ApproveBody {
  pmExplanation: string;
  rootCauseCategory?: string;
  costType?: string;
}

interface RejectBody {
  pmExplanation?: string;
}

interface OverrideBody {
  status: "approved" | "rejected" | "pending";
  pmExplanation?: string;
}

async function getApprovedCOTotal(lineItemId: number): Promise<number> {
  const [row] = await db
    .select({
      total: sql<string>`coalesce(sum(${changeOrdersTable.amountRequested}::numeric), 0)`,
    })
    .from(changeOrdersTable)
    .where(
      and(
        eq(changeOrdersTable.lineItemId, lineItemId),
        eq(changeOrdersTable.status, "approved")
      )
    );
  return parseFloat(row?.total || "0");
}

async function getLineBudgetSummary(lineItemId: number) {
  const [lineItem] = await db
    .select()
    .from(lineItemsTable)
    .where(eq(lineItemsTable.id, lineItemId))
    .limit(1);

  if (!lineItem) return null;

  const approvedCOTotal = await getApprovedCOTotal(lineItemId);
  const totalBudgeted = parseFloat(lineItem.totalBudgeted);
  const totalAuthorized = totalBudgeted + approvedCOTotal;

  return { totalBudgeted, approvedCOTotal, totalAuthorized };
}

// POST /api/change-orders — contractor submits own; pm/ops/owner can submit on behalf
router.post("/", authenticateToken, async (req, res) => {
  const user = req.user!;
  const body: ChangeOrderCreateBody & { submittedOnBehalfOfUserId?: string | number; adminReason?: string; costType?: string } = req.body;
  const { jobId, lineItemId, trade, amountRequested, description, submittedOnBehalfOfUserId, adminReason, costType } = body;
  const VALID_COST_TYPES = ["general", "labor", "constructionMaterials", "designMaterials"];
  const resolvedCostType = VALID_COST_TYPES.includes(costType as string) ? (costType as string) : "general";

  const isAdmin = user.role === "pm" || user.role === "ops" || user.role === "owner";
  const isOnBehalf = submittedOnBehalfOfUserId != null;

  if (!isAdmin && user.role !== "contractor") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  if (isOnBehalf && !isAdmin) {
    res.status(403).json({ error: "Only pm, ops, or owner can submit change orders on behalf of a contractor" });
    return;
  }

  if (!jobId || !lineItemId || !trade || !amountRequested || !description) {
    res.status(400).json({
      error: "jobId, lineItemId, trade, amountRequested, and description are required",
    });
    return;
  }

  if (description.trim().length < 20) {
    res.status(400).json({ error: "Description must be at least 20 characters" });
    return;
  }

  if (isOnBehalf) {
    if (!adminReason || adminReason.trim().length < 20) {
      res.status(400).json({ error: "An internal reason of at least 20 characters is required when adding a change order on behalf of a contractor" });
      return;
    }
  }

  const amount = parseFloat(String(amountRequested));
  if (isNaN(amount) || amount <= 0) {
    res.status(400).json({ error: "amountRequested must be a positive number" });
    return;
  }

  const parsedJobId = parseInt(String(jobId));
  const parsedLineItemId = parseInt(String(lineItemId));

  const [job] = await db
    .select()
    .from(jobsTable)
    .where(eq(jobsTable.id, parsedJobId))
    .limit(1);

  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  // Determine whose line item to look up
  const contractorUserId = isOnBehalf ? parseInt(String(submittedOnBehalfOfUserId)) : user.id;

  const lineItemQuery = isAdmin && isOnBehalf
    ? and(eq(lineItemsTable.id, parsedLineItemId), eq(lineItemsTable.jobId, parsedJobId), eq(lineItemsTable.assignedToUserId, contractorUserId))
    : and(eq(lineItemsTable.id, parsedLineItemId), eq(lineItemsTable.jobId, parsedJobId), eq(lineItemsTable.assignedToUserId, user.id));

  const [lineItem] = await db
    .select()
    .from(lineItemsTable)
    .where(lineItemQuery!)
    .limit(1);

  if (!lineItem) {
    res.status(403).json({ error: isOnBehalf ? "Line item not found or not assigned to the specified contractor" : "Line item not found or not assigned to you for this job" });
    return;
  }

  // Reject if this line item is a parent (has children) — only leaf items can receive change orders
  const [childOfLineItem] = await db
    .select({ id: lineItemsTable.id })
    .from(lineItemsTable)
    .where(eq(lineItemsTable.parentLineItemId, parsedLineItemId))
    .limit(1);

  if (childOfLineItem) {
    res.status(400).json({
      error: "Change orders cannot be submitted against a category that has sub-items — submit against the individual sub-items instead",
    });
    return;
  }

  const [changeOrder] = await db
    .insert(changeOrdersTable)
    .values({
      jobId: parsedJobId,
      lineItemId: parsedLineItemId,
      requestedByUserId: contractorUserId,
      amountRequested: amount.toFixed(2),
      trade: trade.trim(),
      description: description.trim(),
      status: "pending",
      costType: resolvedCostType,
      adminInitiated: isOnBehalf,
      adminInitiatedBy: isOnBehalf ? user.id : null,
      adminReason: isOnBehalf ? adminReason!.trim() : null,
    })
    .returning();

  if (isOnBehalf) {
    await db.insert(auditLogTable).values({
      userId: user.id,
      action: "change_order_created_on_behalf",
      recordType: "change_order",
      recordId: changeOrder.id,
    });
  }

  const budget = await getLineBudgetSummary(parsedLineItemId);

  res.status(201).json({ ...changeOrder, ...budget });
});

// GET /api/change-orders — role-aware
router.get("/", authenticateToken, async (req, res) => {
  const user = req.user!;

  const baseQuery = db
    .select({
      id: changeOrdersTable.id,
      jobId: changeOrdersTable.jobId,
      jobAddress: jobsTable.address,
      lineItemId: changeOrdersTable.lineItemId,
      lineItemTrade: lineItemsTable.trade,
      lineItemTotalBudgeted: lineItemsTable.totalBudgeted,
      trade: changeOrdersTable.trade,
      requestedByUserId: changeOrdersTable.requestedByUserId,
      contractorName: usersTable.name,
      contractorCompany: usersTable.companyName,
      amountRequested: changeOrdersTable.amountRequested,
      description: changeOrdersTable.description,
      status: changeOrdersTable.status,
      pmExplanation: changeOrdersTable.pmExplanation,
      adminInitiated: changeOrdersTable.adminInitiated,
      adminReason: changeOrdersTable.adminReason,
      adminInitiatedBy: changeOrdersTable.adminInitiatedBy,
      createdAt: changeOrdersTable.createdAt,
    })
    .from(changeOrdersTable)
    .innerJoin(jobsTable, eq(jobsTable.id, changeOrdersTable.jobId))
    .leftJoin(lineItemsTable, eq(lineItemsTable.id, changeOrdersTable.lineItemId))
    .innerJoin(usersTable, eq(usersTable.id, changeOrdersTable.requestedByUserId))
    .orderBy(changeOrdersTable.createdAt);

  const changeOrders =
    user.role === "contractor"
      ? await baseQuery.where(
          and(
            eq(changeOrdersTable.requestedByUserId, user.id),
            ne(changeOrdersTable.adminInitiated, true)
          )
        )
      : await baseQuery.where(ne(changeOrdersTable.adminInitiated, true));

  res.json(changeOrders);
});

// GET /api/change-orders/:id
router.get("/:id", authenticateToken, async (req, res) => {
  const id = parseInt(req.params.id);
  const user = req.user!;

  const [changeOrder] = await db
    .select({
      id: changeOrdersTable.id,
      jobId: changeOrdersTable.jobId,
      jobAddress: jobsTable.address,
      lineItemId: changeOrdersTable.lineItemId,
      lineItemTrade: lineItemsTable.trade,
      trade: changeOrdersTable.trade,
      requestedByUserId: changeOrdersTable.requestedByUserId,
      contractorName: usersTable.name,
      contractorCompany: usersTable.companyName,
      amountRequested: changeOrdersTable.amountRequested,
      description: changeOrdersTable.description,
      status: changeOrdersTable.status,
      pmExplanation: changeOrdersTable.pmExplanation,
      createdAt: changeOrdersTable.createdAt,
    })
    .from(changeOrdersTable)
    .innerJoin(jobsTable, eq(jobsTable.id, changeOrdersTable.jobId))
    .leftJoin(lineItemsTable, eq(lineItemsTable.id, changeOrdersTable.lineItemId))
    .innerJoin(usersTable, eq(usersTable.id, changeOrdersTable.requestedByUserId))
    .where(eq(changeOrdersTable.id, id))
    .limit(1);

  if (!changeOrder) {
    res.status(404).json({ error: "Change order not found" });
    return;
  }

  if (user.role === "contractor" && changeOrder.requestedByUserId !== user.id) {
    res.status(403).json({ error: "Access denied" });
    return;
  }

  const budget = changeOrder.lineItemId
    ? await getLineBudgetSummary(changeOrder.lineItemId)
    : null;

  res.json({ ...changeOrder, ...budget });
});

// PATCH /api/change-orders/:id/approve — pm, ops, owner
router.patch(
  "/:id/approve",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    const user = req.user!;
    const body: ApproveBody = req.body;

    if (!body.pmExplanation || body.pmExplanation.trim().length < 20) {
      res.status(400).json({
        error: "pm_explanation is required and must be at least 20 characters",
      });
      return;
    }

    if (body.rootCauseCategory && !ROOT_CAUSE_CATEGORIES.includes(body.rootCauseCategory as typeof ROOT_CAUSE_CATEGORIES[number])) {
      res.status(400).json({ error: `rootCauseCategory must be one of: ${ROOT_CAUSE_CATEGORIES.join(", ")}` });
      return;
    }

    const [changeOrder] = await db
      .select()
      .from(changeOrdersTable)
      .where(eq(changeOrdersTable.id, id))
      .limit(1);

    if (!changeOrder) {
      res.status(404).json({ error: "Change order not found" });
      return;
    }

    if (changeOrder.status !== "pending") {
      res.status(400).json({ error: "Only pending change orders can be approved" });
      return;
    }

    const VALID_COST_TYPES = ["general", "labor", "constructionMaterials", "designMaterials"];
    const resolvedCostType = body.costType && VALID_COST_TYPES.includes(body.costType) ? body.costType : undefined;

    const [updated] = await db
      .update(changeOrdersTable)
      .set({
        status: "approved",
        pmExplanation: body.pmExplanation.trim(),
        rootCauseCategory: body.rootCauseCategory?.trim() || null,
        ...(resolvedCostType ? { costType: resolvedCostType } : {}),
      })
      .where(eq(changeOrdersTable.id, id))
      .returning();

    await db.insert(auditLogTable).values({
      userId: user.id,
      action: "change_order_approved",
      recordType: "change_order",
      recordId: id,
    });

    const lineItemId = changeOrder.lineItemId!;
    const budget = await getLineBudgetSummary(lineItemId);

    res.json({ ...updated, ...budget });
  }
);

// POST /api/change-orders/:id/split-approve — pm, ops, owner
router.post(
  "/:id/split-approve",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const user = req.user!;
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    const [co] = await db
      .select()
      .from(changeOrdersTable)
      .where(eq(changeOrdersTable.id, id))
      .limit(1);

    if (!co) { res.status(404).json({ error: "Change order not found" }); return; }
    if (co.status !== "pending") {
      res.status(400).json({ error: "Only pending change orders can be split-approved" });
      return;
    }

    const { pmExplanation, rootCauseCategory, costType, items } = req.body as {
      pmExplanation: string;
      rootCauseCategory?: string;
      costType?: string;
      items: Array<{
        description: string;
        amount: number;
        line_item_id?: number;
        new_line_item?: {
          parent_line_item_id?: number;
          new_parent_trade?: string;
          trade: string;
          name: string;
          description: string;
          quantity: number;
          unit: string;
          price_per_unit: number;
        };
      }>;
    };

    if (!pmExplanation || pmExplanation.trim().length < 20) {
      res.status(400).json({ error: "pmExplanation is required and must be at least 20 characters" });
      return;
    }

    if (!Array.isArray(items) || items.length < 1) {
      res.status(400).json({ error: "At least one item is required" });
      return;
    }

    const totalRequested = parseFloat(co.amountRequested);
    const allocatedTotal = items.reduce((sum, it) => sum + Number(it.amount), 0);
    if (Math.abs(allocatedTotal - totalRequested) > 0.005) {
      res.status(400).json({
        error: `Item amounts (${allocatedTotal.toFixed(2)}) must equal original amount (${totalRequested.toFixed(2)})`,
      });
      return;
    }

    const VALID_COST_TYPES = ["general", "labor", "constructionMaterials", "designMaterials"];
    const resolvedCostType = costType && VALID_COST_TYPES.includes(costType) ? costType : co.costType ?? "general";

    const jobId = co.jobId;

    for (const item of items) {
      const itemAmount = Number(item.amount);

      if (item.line_item_id) {
        const parsedLiId = parseInt(String(item.line_item_id));
        const [li] = await db
          .select({ trade: lineItemsTable.trade })
          .from(lineItemsTable)
          .where(eq(lineItemsTable.id, parsedLiId))
          .limit(1);

        await db.insert(changeOrdersTable).values({
          jobId,
          lineItemId: parsedLiId,
          requestedByUserId: co.requestedByUserId,
          amountRequested: itemAmount.toFixed(2),
          trade: li?.trade ?? co.trade,
          description: item.description.trim() || co.description,
          status: "approved",
          costType: resolvedCostType,
          pmExplanation: pmExplanation.trim(),
          rootCauseCategory: rootCauseCategory?.trim() || null,
          adminInitiated: true,
          adminInitiatedBy: user.id,
          adminReason: `Split from CO #${id} — approved by ${user.name}`,
        });
      } else if (item.new_line_item) {
        const nl = item.new_line_item;
        const qty = parseFloat(String(nl.quantity));
        const ppu = parseFloat(String(nl.price_per_unit));
        const total = (qty * ppu).toFixed(2);

        let resolvedParentId: number | null = nl.parent_line_item_id ? parseInt(String(nl.parent_line_item_id)) : null;
        if (nl.new_parent_trade && String(nl.new_parent_trade).trim()) {
          const [newParent] = await db.insert(lineItemsTable).values({
            jobId,
            parentLineItemId: null,
            trade: String(nl.new_parent_trade).trim(),
            description: String(nl.new_parent_trade).trim(),
            quantity: "1",
            unit: "ls",
            pricePerUnit: "0.00",
            totalBudgeted: "0.00",
            wasMissingFromSow: true,
            postSowAddition: true,
            postSowReason: "New trade group created from split change order approval",
            addedByUserId: user.id,
          }).returning();
          resolvedParentId = newParent.id;
        }

        const contractorUserId = co.requestedByUserId ?? null;

        const [newLi] = await db.insert(lineItemsTable).values({
          jobId,
          parentLineItemId: resolvedParentId,
          trade: nl.trade.trim(),
          name: nl.name.trim(),
          description: nl.description ? String(nl.description).trim() : "",
          quantity: qty.toString(),
          unit: nl.unit.trim(),
          pricePerUnit: ppu.toFixed(2),
          totalBudgeted: total,
          assignedToUserId: contractorUserId,
          wasMissingFromSow: true,
          postSowAddition: true,
          postSowReason: "Created from split change order approval",
          addedByUserId: user.id,
        }).returning();

        // Ensure the contractor has a job assignment so the item appears in their builder
        if (contractorUserId) {
          const existing = await db
            .select()
            .from(jobAssignmentsTable)
            .where(and(eq(jobAssignmentsTable.jobId, jobId), eq(jobAssignmentsTable.userId, contractorUserId)));
          if (existing.length === 0) {
            await db.insert(jobAssignmentsTable).values({ jobId, userId: contractorUserId });
          }
        }

        await db.insert(changeOrdersTable).values({
          jobId,
          lineItemId: newLi.id,
          requestedByUserId: co.requestedByUserId,
          amountRequested: itemAmount.toFixed(2),
          trade: nl.trade.trim(),
          description: item.description.trim() || co.description,
          status: "approved",
          costType: resolvedCostType,
          pmExplanation: pmExplanation.trim(),
          rootCauseCategory: rootCauseCategory?.trim() || null,
          adminInitiated: true,
          adminInitiatedBy: user.id,
          adminReason: `Split from CO #${id} — approved by ${user.name}`,
        });
      } else {
        res.status(400).json({ error: "Each item requires line_item_id or new_line_item" });
        return;
      }
    }

    await db
      .update(changeOrdersTable)
      .set({
        status: "approved",
        pmExplanation: pmExplanation.trim(),
        rootCauseCategory: rootCauseCategory?.trim() || null,
        costType: resolvedCostType,
      })
      .where(eq(changeOrdersTable.id, id));

    await db.insert(auditLogTable).values({
      userId: user.id,
      action: "change_order_split_approved",
      recordType: "change_order",
      recordId: id,
    });

    res.json({ success: true, splitCount: items.length });
  }
);

// PATCH /api/change-orders/:id/reject — pm, ops, owner
router.patch(
  "/:id/reject",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    const user = req.user!;
    const body: RejectBody = req.body;

    const [changeOrder] = await db
      .select()
      .from(changeOrdersTable)
      .where(eq(changeOrdersTable.id, id))
      .limit(1);

    if (!changeOrder) {
      res.status(404).json({ error: "Change order not found" });
      return;
    }

    if (changeOrder.status !== "pending") {
      res.status(400).json({ error: "Only pending change orders can be rejected" });
      return;
    }

    const [updated] = await db
      .update(changeOrdersTable)
      .set({
        status: "rejected",
        pmExplanation: body.pmExplanation?.trim() || null,
      })
      .where(eq(changeOrdersTable.id, id))
      .returning();

    await db.insert(auditLogTable).values({
      userId: user.id,
      action: "change_order_rejected",
      recordType: "change_order",
      recordId: id,
    });

    res.json(updated);
  }
);

// PATCH /api/change-orders/:id/override — owner only
router.patch(
  "/:id/override",
  authenticateToken,
  requireRole("owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    const user = req.user!;
    const body: OverrideBody = req.body;

    if (!["approved", "rejected", "pending"].includes(body.status)) {
      res.status(400).json({ error: "status must be approved, rejected, or pending" });
      return;
    }

    const [changeOrder] = await db
      .select()
      .from(changeOrdersTable)
      .where(eq(changeOrdersTable.id, id))
      .limit(1);

    if (!changeOrder) {
      res.status(404).json({ error: "Change order not found" });
      return;
    }

    const [updated] = await db
      .update(changeOrdersTable)
      .set({
        status: body.status,
        pmExplanation:
          body.pmExplanation !== undefined
            ? body.pmExplanation.trim() || null
            : changeOrder.pmExplanation,
      })
      .where(eq(changeOrdersTable.id, id))
      .returning();

    await db.insert(auditLogTable).values({
      userId: user.id,
      action: "change_order_overridden",
      recordType: "change_order",
      recordId: id,
    });

    const lineItemId = changeOrder.lineItemId!;
    const budget = await getLineBudgetSummary(lineItemId);

    res.json({ ...updated, ...budget });
  }
);

// POST /api/change-orders/:id/split — pm, ops, owner
router.post(
  "/:id/split",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    const user = req.user!;
    const { items, rootCauseCategory, pmExplanation } = req.body as {
      items: { description: string; amountRequested: number | string; lineItemId: number | string; trade: string }[];
      rootCauseCategory: string;
      pmExplanation: string;
    };

    if (!Array.isArray(items) || items.length < 2) {
      res.status(400).json({ error: "items must be an array with at least 2 entries" });
      return;
    }

    if (!pmExplanation || pmExplanation.trim().length < 20) {
      res.status(400).json({ error: "pmExplanation must be at least 20 characters" });
      return;
    }

    if (!rootCauseCategory || !ROOT_CAUSE_CATEGORIES.includes(rootCauseCategory as typeof ROOT_CAUSE_CATEGORIES[number])) {
      res.status(400).json({ error: `rootCauseCategory must be one of: ${ROOT_CAUSE_CATEGORIES.join(", ")}` });
      return;
    }

    const [co] = await db
      .select()
      .from(changeOrdersTable)
      .where(eq(changeOrdersTable.id, id))
      .limit(1);

    if (!co) {
      res.status(404).json({ error: "Change order not found" });
      return;
    }

    if (co.status !== "pending") {
      res.status(400).json({ error: "Only pending change orders can be split" });
      return;
    }

    const originalAmount = parseFloat(co.amountRequested);
    const itemsTotal = items.reduce((sum, item) => sum + parseFloat(String(item.amountRequested)), 0);
    if (Math.abs(itemsTotal - originalAmount) > 0.01) {
      res.status(400).json({
        error: `Item amounts (${itemsTotal.toFixed(2)}) must sum to the original amount (${originalAmount.toFixed(2)})`,
      });
      return;
    }

    for (const item of items) {
      if (!item.description || String(item.description).trim().length < 1) {
        res.status(400).json({ error: "Each item must have a description" });
        return;
      }
      const amount = parseFloat(String(item.amountRequested));
      if (isNaN(amount) || amount <= 0) {
        res.status(400).json({ error: "Each item amountRequested must be a positive number" });
        return;
      }
      const parsedLineItemId = parseInt(String(item.lineItemId));
      if (!parsedLineItemId || isNaN(parsedLineItemId)) {
        res.status(400).json({ error: "Each item must have a valid lineItemId" });
        return;
      }
      if (!item.trade || String(item.trade).trim().length < 1) {
        res.status(400).json({ error: "Each item must have a trade" });
        return;
      }
      const [lineItem] = await db
        .select({ id: lineItemsTable.id })
        .from(lineItemsTable)
        .where(and(eq(lineItemsTable.id, parsedLineItemId), eq(lineItemsTable.jobId, co.jobId)))
        .limit(1);
      if (!lineItem) {
        res.status(400).json({ error: `Line item ${item.lineItemId} not found for this job` });
        return;
      }
    }

    const created = await db.transaction(async (tx) => {
      await tx
        .update(changeOrdersTable)
        .set({
          status: "rejected",
          pmExplanation: `Split into ${items.length} change orders by PM`,
        })
        .where(eq(changeOrdersTable.id, id));

      const rows = await tx
        .insert(changeOrdersTable)
        .values(
          items.map((item) => ({
            jobId: co.jobId,
            lineItemId: parseInt(String(item.lineItemId)),
            requestedByUserId: co.requestedByUserId,
            amountRequested: parseFloat(String(item.amountRequested)).toFixed(2),
            trade: String(item.trade).trim(),
            description: String(item.description).trim(),
            status: "approved" as const,
            pmExplanation: pmExplanation.trim(),
            rootCauseCategory: rootCauseCategory.trim(),
            adminInitiated: true,
            adminInitiatedBy: user.id,
            adminReason: `Split from change order #${id}`,
          }))
        )
        .returning();

      await tx.insert(auditLogTable).values({
        userId: user.id,
        action: "change_order_split",
        recordType: "change_order",
        recordId: id,
      });

      return rows;
    });

    res.status(201).json({ created, splitCount: created.length });
  }
);

// DELETE /api/change-orders/:id — pm/ops/owner only (admin delete)
router.delete("/:id", authenticateToken, requireRole("pm", "ops", "owner"), async (req, res) => {
  const id = parseInt(req.params.id);
  const user = req.user!;

  const [changeOrder] = await db
    .select()
    .from(changeOrdersTable)
    .where(eq(changeOrdersTable.id, id))
    .limit(1);

  if (!changeOrder) {
    res.status(404).json({ error: "Change order not found" });
    return;
  }

  // Delete the change order
  await db.delete(changeOrdersTable).where(eq(changeOrdersTable.id, id));

  // Log the deletion
  await db.insert(auditLogTable).values({
    userId: user.id,
    action: "change_order_deleted",
    recordType: "change_order",
    recordId: id,
  });

  res.json({ success: true, message: "Change order deleted" });
});

export default router;
