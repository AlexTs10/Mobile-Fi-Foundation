import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  missingLineItemRequestsTable,
  lineItemsTable,
  jobsTable,
  jobAssignmentsTable,
  usersTable,
  auditLogTable,
} from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

// POST /api/missing-line-item-requests — contractor only
router.post("/", authenticateToken, requireRole("contractor"), async (req, res) => {
  const user = req.user!;
  const { jobId, trade, description, quotedAmount } = req.body;

  if (!jobId || !trade || !description || quotedAmount == null) {
    res.status(400).json({ error: "jobId, trade, description, and quotedAmount are required" });
    return;
  }

  if (description.trim().length < 20) {
    res.status(400).json({ error: "Description must be at least 20 characters" });
    return;
  }

  const amount = parseFloat(String(quotedAmount));
  if (isNaN(amount) || amount <= 0) {
    res.status(400).json({ error: "quotedAmount must be a positive number" });
    return;
  }

  const parsedJobId = parseInt(String(jobId));

  const [job] = await db
    .select()
    .from(jobsTable)
    .where(eq(jobsTable.id, parsedJobId))
    .limit(1);

  if (!job) {
    res.status(404).json({ error: "Job not found" });
    return;
  }

  const [assignment] = await db
    .select()
    .from(jobAssignmentsTable)
    .where(and(eq(jobAssignmentsTable.jobId, parsedJobId), eq(jobAssignmentsTable.userId, user.id)))
    .limit(1);

  if (!assignment) {
    res.status(403).json({ error: "You are not assigned to this job" });
    return;
  }

  const [request] = await db
    .insert(missingLineItemRequestsTable)
    .values({
      jobId: parsedJobId,
      requestedByUserId: user.id,
      trade: trade.trim(),
      description: description.trim(),
      quotedAmount: amount.toFixed(2),
      status: "pending",
    })
    .returning();

  res.status(201).json(request);
});

// GET /api/missing-line-item-requests — role-aware
router.get("/", authenticateToken, async (req, res) => {
  const user = req.user!;

  const rows = await db
    .select({
      id: missingLineItemRequestsTable.id,
      jobId: missingLineItemRequestsTable.jobId,
      jobAddress: jobsTable.address,
      requestedByUserId: missingLineItemRequestsTable.requestedByUserId,
      contractorName: usersTable.name,
      trade: missingLineItemRequestsTable.trade,
      description: missingLineItemRequestsTable.description,
      quotedAmount: missingLineItemRequestsTable.quotedAmount,
      pmAdjustedAmount: missingLineItemRequestsTable.pmAdjustedAmount,
      status: missingLineItemRequestsTable.status,
      reason: missingLineItemRequestsTable.reason,
      createdAt: missingLineItemRequestsTable.createdAt,
    })
    .from(missingLineItemRequestsTable)
    .innerJoin(jobsTable, eq(jobsTable.id, missingLineItemRequestsTable.jobId))
    .innerJoin(usersTable, eq(usersTable.id, missingLineItemRequestsTable.requestedByUserId))
    .orderBy(missingLineItemRequestsTable.createdAt);

  if (user.role === "contractor") {
    res.json(rows.filter((r) => r.requestedByUserId === user.id));
    return;
  }

  res.json(rows);
});

// GET /api/missing-line-item-requests/:id
router.get("/:id", authenticateToken, async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const [row] = await db
    .select({
      id: missingLineItemRequestsTable.id,
      jobId: missingLineItemRequestsTable.jobId,
      jobAddress: jobsTable.address,
      requestedByUserId: missingLineItemRequestsTable.requestedByUserId,
      contractorName: usersTable.name,
      trade: missingLineItemRequestsTable.trade,
      description: missingLineItemRequestsTable.description,
      quotedAmount: missingLineItemRequestsTable.quotedAmount,
      pmAdjustedAmount: missingLineItemRequestsTable.pmAdjustedAmount,
      status: missingLineItemRequestsTable.status,
      reason: missingLineItemRequestsTable.reason,
      createdAt: missingLineItemRequestsTable.createdAt,
    })
    .from(missingLineItemRequestsTable)
    .innerJoin(jobsTable, eq(jobsTable.id, missingLineItemRequestsTable.jobId))
    .innerJoin(usersTable, eq(usersTable.id, missingLineItemRequestsTable.requestedByUserId))
    .where(eq(missingLineItemRequestsTable.id, id))
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Request not found" });
    return;
  }

  const user = req.user!;
  if (user.role === "contractor" && row.requestedByUserId !== user.id) {
    res.status(403).json({ error: "Access denied" });
    return;
  }

  res.json(row);
});

// PATCH /api/missing-line-item-requests/:id/approve — pm/ops/owner
router.patch(
  "/:id/approve",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    const user = req.user!;
    const { pmAdjustedAmount, unit, quantity, pricePerUnit, parentLineItemId, newParentTrade, existingLineItemId, matchedJobId } = req.body;

    const [mlir] = await db
      .select()
      .from(missingLineItemRequestsTable)
      .where(eq(missingLineItemRequestsTable.id, id))
      .limit(1);

    if (!mlir) { res.status(404).json({ error: "Request not found" }); return; }
    if (mlir.status !== "pending") { res.status(400).json({ error: "Only pending requests can be approved" }); return; }

    const approvedAmount = pmAdjustedAmount
      ? parseFloat(String(pmAdjustedAmount))
      : parseFloat(mlir.quotedAmount);

    // Path A: link to an existing SOW line item (no new line item created)
    if (existingLineItemId) {
      const parsedExistingId = parseInt(String(existingLineItemId));
      if (isNaN(parsedExistingId)) { res.status(400).json({ error: "Invalid existingLineItemId" }); return; }

      const result = await db.transaction(async (tx) => {
        const [existing] = await tx.select().from(lineItemsTable).where(eq(lineItemsTable.id, parsedExistingId)).limit(1);
        if (!existing) throw new Error("Line item not found");

        const [updated] = await tx
          .update(missingLineItemRequestsTable)
          .set({
            status: "approved",
            pmAdjustedAmount: approvedAmount.toFixed(2),
            resolvedLineItemId: parsedExistingId,
          })
          .where(eq(missingLineItemRequestsTable.id, id))
          .returning();

        await tx.insert(auditLogTable).values({
          userId: user.id,
          action: "missing_line_item_approved",
          recordType: "missing_line_item_request",
          recordId: id,
        });

        return { lineItem: existing, request: updated };
      });

      res.json(result);
      return;
    }

    // Path B: create a new child line item under a parent trade group
    if (!unit || quantity == null || pricePerUnit == null) {
      res.status(400).json({ error: "unit, quantity, and pricePerUnit are required to create the line item" });
      return;
    }
    if (!parentLineItemId && !newParentTrade) {
      res.status(400).json({ error: "You must select an existing trade group or provide a new trade group name" });
      return;
    }

    const effectiveJobId = matchedJobId ? parseInt(String(matchedJobId)) : mlir.jobId;
    const qty = parseFloat(String(quantity));
    const ppu = parseFloat(String(pricePerUnit));
    const total = (qty * ppu).toFixed(2);

    const result = await db.transaction(async (tx) => {
      let resolvedParentId: number;

      if (parentLineItemId) {
        const parsedParentId = parseInt(String(parentLineItemId));
        if (isNaN(parsedParentId)) throw new Error("Invalid parentLineItemId");
        const [parent] = await tx
          .select()
          .from(lineItemsTable)
          .where(eq(lineItemsTable.id, parsedParentId))
          .limit(1);
        if (!parent) throw new Error("Selected trade group not found");
        resolvedParentId = parsedParentId;
      } else {
        const tradeName = String(newParentTrade).trim();
        if (!tradeName) throw new Error("New trade group name cannot be empty");
        const [newParent] = await tx
          .insert(lineItemsTable)
          .values({
            jobId: effectiveJobId,
            parentLineItemId: null,
            trade: tradeName,
            description: tradeName,
            quantity: "1",
            unit: "ls",
            pricePerUnit: "0",
            totalBudgeted: "0",
            addedByUserId: user.id,
          })
          .returning();
        resolvedParentId = newParent.id;
      }

      const [lineItem] = await tx
        .insert(lineItemsTable)
        .values({
          jobId: effectiveJobId,
          parentLineItemId: resolvedParentId,
          trade: mlir.trade,
          description: mlir.description,
          quantity: qty.toString(),
          unit: unit.trim(),
          pricePerUnit: ppu.toString(),
          totalBudgeted: total,
          assignedToUserId: mlir.requestedByUserId,
          wasMissingFromSow: true,
          originalQuotedAmount: mlir.quotedAmount,
          addedByUserId: user.id,
        })
        .returning();

      const [updated] = await tx
        .update(missingLineItemRequestsTable)
        .set({
          status: "approved",
          pmAdjustedAmount: approvedAmount.toFixed(2),
        })
        .where(eq(missingLineItemRequestsTable.id, id))
        .returning();

      await tx.insert(auditLogTable).values({
        userId: user.id,
        action: "missing_line_item_approved",
        recordType: "missing_line_item_request",
        recordId: id,
      });

      return { lineItem, request: updated };
    });

    res.json(result);
  }
);

// PATCH /api/missing-line-item-requests/:id/paid — owner only
router.patch(
  "/:id/paid",
  authenticateToken,
  requireRole("owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    const user = req.user!;

    const [mlir] = await db
      .select()
      .from(missingLineItemRequestsTable)
      .where(eq(missingLineItemRequestsTable.id, id))
      .limit(1);

    if (!mlir) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    if (mlir.status !== "approved") {
      res.status(400).json({ error: "Only approved requests can be marked as paid" });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(missingLineItemRequestsTable)
        .set({ status: "paid" })
        .where(eq(missingLineItemRequestsTable.id, id))
        .returning();

      await tx.insert(auditLogTable).values({
        userId: user.id,
        action: "missing_line_item_paid",
        recordType: "missing_line_item_request",
        recordId: id,
      });

      return row;
    });

    res.json(updated);
  }
);

// PATCH /api/missing-line-item-requests/:id/reject — pm/ops/owner
router.patch(
  "/:id/reject",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }
    const user = req.user!;
    const { reason } = req.body;

    const [mlir] = await db
      .select()
      .from(missingLineItemRequestsTable)
      .where(eq(missingLineItemRequestsTable.id, id))
      .limit(1);

    if (!mlir) {
      res.status(404).json({ error: "Request not found" });
      return;
    }

    if (mlir.status !== "pending") {
      res.status(400).json({ error: "Only pending requests can be rejected" });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(missingLineItemRequestsTable)
        .set({ status: "rejected", reason: reason?.trim() || null })
        .where(eq(missingLineItemRequestsTable.id, id))
        .returning();

      await tx.insert(auditLogTable).values({
        userId: user.id,
        action: reason?.trim()
          ? `missing_line_item_rejected: ${reason.trim()}`
          : "missing_line_item_rejected",
        recordType: "missing_line_item_request",
        recordId: id,
      });

      return row;
    });

    res.json(updated);
  }
);

export default router;
