import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  contractorRequestsTable,
  changeOrdersTable,
  missingLineItemRequestsTable,
  lineItemsTable,
  jobsTable,
  jobAssignmentsTable,
  usersTable,
  auditLogTable,
  tradesTable,
} from "@workspace/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

const VALID_COST_TYPES = ["general", "labor", "constructionMaterials", "designMaterials"] as const;
type CostType = typeof VALID_COST_TYPES[number];

interface SubmitBody {
  jobId: string | number;
  lineItemId?: string | number | null;
  trade: string;
  description: string;
  amountRequested: string | number;
  costType?: string;
}

interface ClassifyBody {
  action: "change_order" | "missing_line_item" | "reject";
  lineItemId?: string | number | null;
  trade?: string;
  pmExplanation?: string;
  pmAdjustedAmount?: string | number | null;
}

// GET /api/contractor-requests — contractor sees own; PM/ops/owner sees all
router.get("/", authenticateToken, async (req, res) => {
  const user = req.user!;
  const isContractor = user.role === "contractor";

  const rows = await db
    .select({
      id: contractorRequestsTable.id,
      jobId: contractorRequestsTable.jobId,
      jobAddress: jobsTable.address,
      submittedByUserId: contractorRequestsTable.submittedByUserId,
      contractorName: usersTable.name,
      contractorCompany: usersTable.companyName,
      lineItemId: contractorRequestsTable.lineItemId,
      lineItemTrade: lineItemsTable.trade,
      trade: contractorRequestsTable.trade,
      description: contractorRequestsTable.description,
      amountRequested: contractorRequestsTable.amountRequested,
      status: contractorRequestsTable.status,
      classifiedAs: contractorRequestsTable.classifiedAs,
      classifiedByUserId: contractorRequestsTable.classifiedByUserId,
      rejectionReason: contractorRequestsTable.rejectionReason,
      createdAt: contractorRequestsTable.createdAt,
    })
    .from(contractorRequestsTable)
    .innerJoin(jobsTable, eq(jobsTable.id, contractorRequestsTable.jobId))
    .innerJoin(usersTable, eq(usersTable.id, contractorRequestsTable.submittedByUserId))
    .leftJoin(lineItemsTable, eq(lineItemsTable.id, contractorRequestsTable.lineItemId))
    .where(isContractor ? eq(contractorRequestsTable.submittedByUserId, user.id) : undefined)
    .orderBy(desc(contractorRequestsTable.createdAt));

  res.json(rows);
});

// POST /api/contractor-requests — contractor submits
router.post("/", authenticateToken, requireRole("contractor"), async (req, res) => {
  const user = req.user!;
  const body: SubmitBody = req.body;
  const { jobId, lineItemId, trade, description, amountRequested, costType: costTypeRaw } = body;
  const costType: CostType = costTypeRaw && VALID_COST_TYPES.includes(costTypeRaw as CostType) ? (costTypeRaw as CostType) : "general";

  if (!jobId || !description || amountRequested == null) {
    res.status(400).json({ error: "jobId, description, and amountRequested are required" });
    return;
  }

  if (!trade || trade.trim().length < 2) {
    res.status(400).json({ error: "trade is required (min 2 characters)" });
    return;
  }

  if (description.trim().length < 20) {
    res.status(400).json({ error: "Description must be at least 20 characters" });
    return;
  }

  const amount = parseFloat(String(amountRequested));
  if (isNaN(amount) || amount <= 0) {
    res.status(400).json({ error: "amountRequested must be a positive number" });
    return;
  }

  const parsedJobId = parseInt(String(jobId));

  const [job] = await db.select().from(jobsTable).where(eq(jobsTable.id, parsedJobId)).limit(1);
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

  const parsedLineItemId = lineItemId ? parseInt(String(lineItemId)) : null;

  if (parsedLineItemId) {
    const [li] = await db
      .select()
      .from(lineItemsTable)
      .where(and(eq(lineItemsTable.id, parsedLineItemId), eq(lineItemsTable.jobId, parsedJobId)))
      .limit(1);
    if (!li) {
      res.status(400).json({ error: "Line item not found on this job" });
      return;
    }
  }

  const [record] = await db
    .insert(contractorRequestsTable)
    .values({
      jobId: parsedJobId,
      submittedByUserId: user.id,
      lineItemId: parsedLineItemId,
      trade: trade.trim(),
      description: description.trim(),
      amountRequested: amount.toFixed(2),
      status: "pending",
      costType,
    })
    .returning();

  await db.insert(auditLogTable).values({
    userId: user.id,
    action: "contractor_request_submitted",
    recordType: "contractor_request",
    recordId: record.id,
  });

  res.status(201).json(record);
});

// PATCH /api/contractor-requests/:id/classify — PM/ops/owner classifies and handles
router.patch(
  "/:id/classify",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const user = req.user!;
    const id = parseInt(req.params.id);
    const body: ClassifyBody = req.body;
    const { action, lineItemId, trade, pmExplanation, pmAdjustedAmount } = body;

    const [cr] = await db
      .select()
      .from(contractorRequestsTable)
      .where(eq(contractorRequestsTable.id, id))
      .limit(1);

    if (!cr) {
      res.status(404).json({ error: "Contractor request not found" });
      return;
    }

    if (cr.status !== "pending") {
      res.status(400).json({ error: "This request has already been classified" });
      return;
    }

    if (action === "reject") {
      await db
        .update(contractorRequestsTable)
        .set({
          status: "rejected",
          classifiedByUserId: user.id,
          rejectionReason: pmExplanation?.trim() || null,
        })
        .where(eq(contractorRequestsTable.id, id));

      await db.insert(auditLogTable).values({
        userId: user.id,
        action: "contractor_request_rejected",
        recordType: "contractor_request",
        recordId: id,
      });

      res.json({ success: true });
      return;
    }

    if (action === "change_order") {
      const parsedLineItemId = lineItemId
        ? parseInt(String(lineItemId))
        : cr.lineItemId ?? null;

      let resolvedTrade = trade?.trim() || cr.trade || "General";
      if (parsedLineItemId) {
        const [li] = await db
          .select()
          .from(lineItemsTable)
          .where(eq(lineItemsTable.id, parsedLineItemId))
          .limit(1);
        if (!li) {
          res.status(404).json({ error: "Line item not found" });
          return;
        }
        resolvedTrade = trade?.trim() || li.trade;
      }

      const [co] = await db
        .insert(changeOrdersTable)
        .values({
          lineItemId: parsedLineItemId,
          jobId: cr.jobId,
          requestedByUserId: cr.submittedByUserId,
          amountRequested: cr.amountRequested,
          trade: resolvedTrade,
          description: cr.description,
          status: "approved",
          costType: (cr.costType && VALID_COST_TYPES.includes(cr.costType as CostType) ? cr.costType : "general") as CostType,
          pmExplanation: pmExplanation?.trim() || null,
          adminInitiated: true,
          adminInitiatedBy: user.id,
          adminReason: `Classified from contractor request #${id}`,
        })
        .returning();

      await db
        .update(contractorRequestsTable)
        .set({
          status: "approved",
          classifiedAs: "change_order",
          classifiedByUserId: user.id,
        })
        .where(eq(contractorRequestsTable.id, id));

      await db.insert(auditLogTable).values({
        userId: user.id,
        action: "contractor_request_classified_change_order",
        recordType: "contractor_request",
        recordId: id,
      });

      res.json({ success: true, changeOrderId: co.id });
      return;
    }

    if (action === "missing_line_item") {
      const adjustedAmount = pmAdjustedAmount != null ? parseFloat(String(pmAdjustedAmount)) : null;
      const quotedAmount = parseFloat(String(cr.amountRequested));

      const [mlir] = await db
        .insert(missingLineItemRequestsTable)
        .values({
          jobId: cr.jobId,
          requestedByUserId: cr.submittedByUserId,
          trade: trade?.trim() || "Unclassified",
          description: cr.description,
          quotedAmount: quotedAmount.toFixed(2),
          pmAdjustedAmount: adjustedAmount != null ? adjustedAmount.toFixed(2) : null,
          status: "approved",
          reason: pmExplanation?.trim() || null,
        })
        .returning();

      await db
        .update(contractorRequestsTable)
        .set({
          status: "approved",
          classifiedAs: "missing_line_item",
          classifiedByUserId: user.id,
        })
        .where(eq(contractorRequestsTable.id, id));

      await db.insert(auditLogTable).values({
        userId: user.id,
        action: "contractor_request_classified_missing_line_item",
        recordType: "contractor_request",
        recordId: id,
      });

      res.json({ success: true, missingLineItemRequestId: mlir.id });
      return;
    }

    res.status(400).json({ error: "Invalid action. Must be change_order, missing_line_item, or reject." });
  }
);

export default router;
