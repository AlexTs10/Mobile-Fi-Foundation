import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  lineItemsTable,
  jobsTable,
  usersTable,
  changeOrdersTable,
  drawRequestsTable,
  drawRequestLineItemsTable,
} from "@workspace/db/schema";
import { eq, inArray, sql, and } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

type LineItemRow = {
  id: number;
  jobId: number;
  trade: string;
  description: string;
  totalBudgeted: string;
  assignedToUserId: number | null;
  placeholderName: string | null;
  contractorName: string | null;
  contractorCompany: string | null;
};

type LineItemResult = {
  id: number;
  jobId: number;
  trade: string;
  description: string;
  contractorName: string | null;
  contractorCompany: string | null;
  placeholderName: string | null;
  totalBudgeted: number;
  approvedChangeOrderTotal: number;
  totalAuthorized: number;
  totalDrawn: number;
  remaining: number;
  percentDrawn: number;
};

type Totals = {
  totalBudgeted: number;
  approvedChangeOrderTotal: number;
  totalAuthorized: number;
  totalDrawn: number;
  remaining: number;
  percentDrawn: number;
};

function computeTotals(items: LineItemResult[]): Totals {
  const totalBudgeted = items.reduce((s, i) => s + i.totalBudgeted, 0);
  const approvedChangeOrderTotal = items.reduce((s, i) => s + i.approvedChangeOrderTotal, 0);
  const totalAuthorized = items.reduce((s, i) => s + i.totalAuthorized, 0);
  const totalDrawn = items.reduce((s, i) => s + i.totalDrawn, 0);
  const remaining = totalAuthorized - totalDrawn;
  const percentDrawn = totalAuthorized > 0 ? parseFloat(((totalDrawn / totalAuthorized) * 100).toFixed(1)) : 0;
  return { totalBudgeted, approvedChangeOrderTotal, totalAuthorized, totalDrawn, remaining, percentDrawn };
}

async function buildBudgetData(jobIds: number[]) {
  if (jobIds.length === 0) return { jobs: [], portfolioTotals: computeTotals([]) };

  // Fetch all line items with contractor info
  const rawLineItems: LineItemRow[] = await db
    .select({
      id: lineItemsTable.id,
      jobId: lineItemsTable.jobId,
      trade: lineItemsTable.trade,
      description: lineItemsTable.description,
      totalBudgeted: lineItemsTable.totalBudgeted,
      assignedToUserId: lineItemsTable.assignedToUserId,
      placeholderName: lineItemsTable.placeholderName,
      contractorName: usersTable.name,
      contractorCompany: usersTable.companyName,
    })
    .from(lineItemsTable)
    .leftJoin(usersTable, eq(usersTable.id, lineItemsTable.assignedToUserId))
    .where(inArray(lineItemsTable.jobId, jobIds))
    .orderBy(lineItemsTable.jobId, lineItemsTable.id);

  const lineItemIds = rawLineItems.map((li) => li.id);

  if (lineItemIds.length === 0) {
    const jobs = await db.select().from(jobsTable).where(inArray(jobsTable.id, jobIds));
    return {
      jobs: jobs.map((j) => ({
        id: j.id,
        address: j.address,
        status: j.status,
        lineItems: [],
        jobTotals: computeTotals([]),
      })),
      portfolioTotals: computeTotals([]),
    };
  }

  // Batch: approved CO totals per line item
  const coRows = await db
    .select({
      lineItemId: changeOrdersTable.lineItemId,
      total: sql<string>`coalesce(sum(${changeOrdersTable.amountRequested}::numeric), 0)`,
    })
    .from(changeOrdersTable)
    .where(
      and(
        inArray(changeOrdersTable.lineItemId, lineItemIds),
        eq(changeOrdersTable.status, "approved")
      )
    )
    .groupBy(changeOrdersTable.lineItemId);

  const coTotalByLI: Record<number, number> = {};
  for (const row of coRows) {
    if (row.lineItemId !== null) coTotalByLI[row.lineItemId] = parseFloat(row.total);
  }

  // Batch: drawn totals per line item (approved + paid draw requests)
  const drawnRows = await db
    .select({
      lineItemId: drawRequestLineItemsTable.lineItemId,
      total: sql<string>`coalesce(sum(${drawRequestLineItemsTable.dollarAmount}::numeric), 0)`,
    })
    .from(drawRequestLineItemsTable)
    .innerJoin(drawRequestsTable, eq(drawRequestsTable.id, drawRequestLineItemsTable.drawRequestId))
    .where(
      and(
        inArray(drawRequestLineItemsTable.lineItemId, lineItemIds),
        inArray(drawRequestsTable.status, ["approved", "paid"])
      )
    )
    .groupBy(drawRequestLineItemsTable.lineItemId);

  const drawnByLI: Record<number, number> = {};
  for (const row of drawnRows) {
    drawnByLI[row.lineItemId] = parseFloat(row.total);
  }

  // Build enriched line items
  const enriched: LineItemResult[] = rawLineItems.map((li) => {
    const totalBudgeted = parseFloat(li.totalBudgeted);
    const approvedChangeOrderTotal = coTotalByLI[li.id] ?? 0;
    const totalAuthorized = totalBudgeted + approvedChangeOrderTotal;
    const totalDrawn = drawnByLI[li.id] ?? 0;
    const remaining = totalAuthorized - totalDrawn;
    const percentDrawn = totalAuthorized > 0
      ? parseFloat(((totalDrawn / totalAuthorized) * 100).toFixed(1))
      : 0;

    return {
      id: li.id,
      jobId: li.jobId,
      trade: li.trade,
      description: li.description,
      contractorName: li.contractorName,
      contractorCompany: li.contractorCompany,
      placeholderName: li.placeholderName,
      totalBudgeted,
      approvedChangeOrderTotal,
      totalAuthorized,
      totalDrawn,
      remaining,
      percentDrawn,
    };
  });

  // Fetch jobs
  const jobs = await db
    .select()
    .from(jobsTable)
    .where(inArray(jobsTable.id, jobIds))
    .orderBy(jobsTable.id);

  const byJob: Record<number, LineItemResult[]> = {};
  for (const li of enriched) {
    if (!byJob[li.jobId]) byJob[li.jobId] = [];
    byJob[li.jobId].push(li);
  }

  const jobResults = jobs.map((j) => {
    const items = byJob[j.id] ?? [];
    return {
      id: j.id,
      address: j.address,
      status: j.status,
      lineItems: items,
      jobTotals: computeTotals(items),
    };
  });

  const portfolioTotals = computeTotals(enriched);

  return { jobs: jobResults, portfolioTotals };
}

// GET /api/budget-tracker — all jobs, pm/ops/owner
router.get(
  "/",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (_req, res) => {
    const allJobs = await db.select({ id: jobsTable.id }).from(jobsTable).orderBy(jobsTable.id);
    const jobIds = allJobs.map((j) => j.id);
    const data = await buildBudgetData(jobIds);
    res.json(data);
  }
);

// GET /api/budget-tracker/:job_id — single job, pm/ops/owner
router.get(
  "/:jobId",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const jobId = parseInt(req.params.jobId);
    if (isNaN(jobId)) { res.status(400).json({ error: "Invalid job id" }); return; }
    const [job] = await db.select().from(jobsTable).where(eq(jobsTable.id, jobId)).limit(1);
    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }
    const data = await buildBudgetData([jobId]);
    res.json(data);
  }
);

export default router;
