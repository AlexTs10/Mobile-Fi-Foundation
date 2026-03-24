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
  parentLineItemId: number | null;
  trade: string;
  description: string;
  totalBudgeted: string;
  assignedToUserId: number | null;
  placeholderName: string | null;
  contractorName: string | null;
  contractorCompany: string | null;
  wasMissingFromSow: boolean | null;
  postSowAddition: boolean | null;
};

type BudgetLineItem = {
  id: number;
  jobId: number;
  parentLineItemId: number | null;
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
  isParent: boolean;
  wasMissingFromSow: boolean | null;
  postSowAddition: boolean | null;
  children: BudgetLineItem[];
};

type Totals = {
  totalBudgeted: number;
  approvedChangeOrderTotal: number;
  totalAuthorized: number;
  totalDrawn: number;
  remaining: number;
  percentDrawn: number;
};

function computeTotals(items: BudgetLineItem[]): Totals {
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

  // Fetch all line items with contractor info and parentLineItemId
  const rawLineItems: LineItemRow[] = await db
    .select({
      id: lineItemsTable.id,
      jobId: lineItemsTable.jobId,
      parentLineItemId: lineItemsTable.parentLineItemId,
      trade: lineItemsTable.trade,
      description: lineItemsTable.description,
      totalBudgeted: lineItemsTable.totalBudgeted,
      assignedToUserId: lineItemsTable.assignedToUserId,
      placeholderName: lineItemsTable.placeholderName,
      contractorName: usersTable.name,
      contractorCompany: usersTable.companyName,
      wasMissingFromSow: lineItemsTable.wasMissingFromSow,
      postSowAddition: lineItemsTable.postSowAddition,
    })
    .from(lineItemsTable)
    .leftJoin(usersTable, eq(usersTable.id, lineItemsTable.assignedToUserId))
    .where(inArray(lineItemsTable.jobId, jobIds))
    .orderBy(lineItemsTable.jobId, lineItemsTable.id);

  if (rawLineItems.length === 0) {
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

  // Determine which line items are parents (have children)
  const parentIdSet = new Set(
    rawLineItems
      .filter((li) => li.parentLineItemId !== null)
      .map((li) => li.parentLineItemId as number)
  );

  // Only leaf items need financial data from the DB
  const leafItems = rawLineItems.filter((li) => !parentIdSet.has(li.id));
  const leafItemIds = leafItems.map((li) => li.id);

  let coTotalByLI: Record<number, number> = {};
  let drawnByLI: Record<number, number> = {};

  if (leafItemIds.length > 0) {
    // Batch: approved CO totals per leaf line item
    const coRows = await db
      .select({
        lineItemId: changeOrdersTable.lineItemId,
        total: sql<string>`coalesce(sum(${changeOrdersTable.amountRequested}::numeric), 0)`,
      })
      .from(changeOrdersTable)
      .where(
        and(
          inArray(changeOrdersTable.lineItemId, leafItemIds),
          eq(changeOrdersTable.status, "approved")
        )
      )
      .groupBy(changeOrdersTable.lineItemId);

    for (const row of coRows) {
      if (row.lineItemId !== null) coTotalByLI[row.lineItemId] = parseFloat(row.total);
    }

    // Batch: drawn totals per leaf line item (approved + paid draw requests)
    const drawnRows = await db
      .select({
        lineItemId: drawRequestLineItemsTable.lineItemId,
        total: sql<string>`coalesce(sum(${drawRequestLineItemsTable.dollarAmount}::numeric), 0)`,
      })
      .from(drawRequestLineItemsTable)
      .innerJoin(drawRequestsTable, eq(drawRequestsTable.id, drawRequestLineItemsTable.drawRequestId))
      .where(
        and(
          inArray(drawRequestLineItemsTable.lineItemId, leafItemIds),
          inArray(drawRequestsTable.status, ["approved", "paid"])
        )
      )
      .groupBy(drawRequestLineItemsTable.lineItemId);

    for (const row of drawnRows) {
      drawnByLI[row.lineItemId] = parseFloat(row.total);
    }
  }

  // Build enriched line items map (keyed by id)
  const enrichedMap = new Map<number, BudgetLineItem>();

  for (const li of rawLineItems) {
    const isParent = parentIdSet.has(li.id);

    if (isParent) {
      // Parent items: financial totals will be filled from children later
      enrichedMap.set(li.id, {
        id: li.id,
        jobId: li.jobId,
        parentLineItemId: li.parentLineItemId,
        trade: li.trade,
        description: li.description,
        contractorName: li.contractorName,
        contractorCompany: li.contractorCompany,
        placeholderName: li.placeholderName,
        totalBudgeted: 0,
        approvedChangeOrderTotal: 0,
        totalAuthorized: 0,
        totalDrawn: 0,
        remaining: 0,
        percentDrawn: 0,
        isParent: true,
        wasMissingFromSow: li.wasMissingFromSow,
        postSowAddition: li.postSowAddition,
        children: [],
      });
    } else {
      const totalBudgeted = parseFloat(li.totalBudgeted);
      const approvedChangeOrderTotal = coTotalByLI[li.id] ?? 0;
      const totalAuthorized = totalBudgeted + approvedChangeOrderTotal;
      const totalDrawn = drawnByLI[li.id] ?? 0;
      const remaining = totalAuthorized - totalDrawn;
      const percentDrawn = totalAuthorized > 0
        ? parseFloat(((totalDrawn / totalAuthorized) * 100).toFixed(1))
        : 0;

      enrichedMap.set(li.id, {
        id: li.id,
        jobId: li.jobId,
        parentLineItemId: li.parentLineItemId,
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
        isParent: false,
        wasMissingFromSow: li.wasMissingFromSow,
        postSowAddition: li.postSowAddition,
        children: [],
      });
    }
  }

  // Attach children to parents and roll up totals
  const rootItems: BudgetLineItem[] = [];

  for (const li of rawLineItems) {
    const enriched = enrichedMap.get(li.id)!;
    if (li.parentLineItemId !== null && enrichedMap.has(li.parentLineItemId)) {
      enrichedMap.get(li.parentLineItemId)!.children.push(enriched);
    } else if (li.parentLineItemId === null) {
      rootItems.push(enriched);
    }
  }

  // Roll up parent totals from children
  for (const item of rootItems) {
    if (item.isParent && item.children.length > 0) {
      const childTotals = computeTotals(item.children);
      item.totalBudgeted = childTotals.totalBudgeted;
      item.approvedChangeOrderTotal = childTotals.approvedChangeOrderTotal;
      item.totalAuthorized = childTotals.totalAuthorized;
      item.totalDrawn = childTotals.totalDrawn;
      item.remaining = childTotals.remaining;
      item.percentDrawn = childTotals.percentDrawn;
    }
  }

  // Portfolio totals: sum only leaf items (not parent containers)
  const allLeafEnriched = Array.from(enrichedMap.values()).filter((li) => !li.isParent);

  // Fetch jobs
  const jobs = await db
    .select()
    .from(jobsTable)
    .where(inArray(jobsTable.id, jobIds))
    .orderBy(jobsTable.id);

  const byJob: Record<number, BudgetLineItem[]> = {};
  for (const li of rootItems) {
    if (!byJob[li.jobId]) byJob[li.jobId] = [];
    byJob[li.jobId].push(li);
  }

  const jobResults = jobs.map((j) => {
    const items = byJob[j.id] ?? [];
    // Job totals come from leaf items only
    const leafForJob = allLeafEnriched.filter((li) => li.jobId === j.id);
    return {
      id: j.id,
      address: j.address,
      status: j.status,
      lineItems: items,
      jobTotals: computeTotals(leafForJob),
    };
  });

  const portfolioTotals = computeTotals(allLeafEnriched);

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
