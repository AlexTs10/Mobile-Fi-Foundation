import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  lineItemsTable,
  jobsTable,
  usersTable,
  changeOrdersTable,
  drawRequestsTable,
  drawRequestLineItemsTable,
  materialsSpendingTable,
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
  materialsTotal: string | null;
  constructionMaterialsPurchaserType: string;
  designMaterialsTotal: string | null;
  designMaterialsPurchaserType: string;
  assignedToUserId: number | null;
  placeholderName: string | null;
  contractorName: string | null;
  contractorCompany: string | null;
  wasMissingFromSow: boolean | null;
  postSowAddition: boolean | null;
};

type CODetail = {
  id: number;
  amount: number;
  rootCauseCategory: string | null;
  pmExplanation: string | null;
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
  laborTotal: number;
  materialsTotal: number;
  // Construction materials breakdown
  constructionMaterialsNeumannTotal: number;
  constructionMaterialsContractorTotal: number;
  // Design materials breakdown
  designMaterialsTotal: number;
  designMaterialsNeumannTotal: number;
  designMaterialsContractorTotal: number;
  approvedChangeOrderTotal: number;
  laborCOTotal: number;
  constructionMaterialsCOTotal: number;
  designMaterialsCOTotal: number;
  generalCOTotal: number;
  totalAuthorized: number;
  totalDrawn: number;
  remaining: number;
  percentDrawn: number;
  isParent: boolean;
  wasMissingFromSow: boolean | null;
  postSowAddition: boolean | null;
  changeOrders: CODetail[];
  children: BudgetLineItem[];
};

type Totals = {
  totalBudgeted: number;
  laborTotal: number;
  materialsTotal: number;
  constructionMaterialsNeumannTotal: number;
  constructionMaterialsContractorTotal: number;
  designMaterialsTotal: number;
  designMaterialsNeumannTotal: number;
  designMaterialsContractorTotal: number;
  approvedChangeOrderTotal: number;
  laborCOTotal: number;
  constructionMaterialsCOTotal: number;
  designMaterialsCOTotal: number;
  generalCOTotal: number;
  totalAuthorized: number;
  totalDrawn: number;
  remaining: number;
  percentDrawn: number;
};

function computeTotals(items: BudgetLineItem[]): Totals {
  const totalBudgeted = items.reduce((s, i) => s + i.totalBudgeted, 0);
  const laborTotal = items.reduce((s, i) => s + i.laborTotal, 0);
  const materialsTotal = items.reduce((s, i) => s + i.materialsTotal, 0);
  const constructionMaterialsNeumannTotal = items.reduce((s, i) => s + i.constructionMaterialsNeumannTotal, 0);
  const constructionMaterialsContractorTotal = items.reduce((s, i) => s + i.constructionMaterialsContractorTotal, 0);
  const designMaterialsTotal = items.reduce((s, i) => s + i.designMaterialsTotal, 0);
  const designMaterialsNeumannTotal = items.reduce((s, i) => s + i.designMaterialsNeumannTotal, 0);
  const designMaterialsContractorTotal = items.reduce((s, i) => s + i.designMaterialsContractorTotal, 0);
  const approvedChangeOrderTotal = items.reduce((s, i) => s + i.approvedChangeOrderTotal, 0);
  const laborCOTotal = items.reduce((s, i) => s + i.laborCOTotal, 0);
  const constructionMaterialsCOTotal = items.reduce((s, i) => s + i.constructionMaterialsCOTotal, 0);
  const designMaterialsCOTotal = items.reduce((s, i) => s + i.designMaterialsCOTotal, 0);
  const generalCOTotal = items.reduce((s, i) => s + i.generalCOTotal, 0);
  const totalAuthorized = items.reduce((s, i) => s + i.totalAuthorized, 0);
  const totalDrawn = items.reduce((s, i) => s + i.totalDrawn, 0);
  const remaining = totalAuthorized - totalDrawn;
  const percentDrawn = totalAuthorized > 0 ? parseFloat(((totalDrawn / totalAuthorized) * 100).toFixed(1)) : 0;
  return {
    totalBudgeted, laborTotal, materialsTotal,
    constructionMaterialsNeumannTotal, constructionMaterialsContractorTotal,
    designMaterialsTotal, designMaterialsNeumannTotal, designMaterialsContractorTotal,
    approvedChangeOrderTotal, laborCOTotal, constructionMaterialsCOTotal,
    designMaterialsCOTotal, generalCOTotal,
    totalAuthorized, totalDrawn, remaining, percentDrawn,
  };
}

async function buildBudgetData(jobIds: number[]) {
  if (jobIds.length === 0) {
    const emptyTotals = computeTotals([]);
    return {
      jobs: [],
      portfolioTotals: {
        ...emptyTotals,
        totalMaterialsBudget: 0,
        totalMaterialsSpent: 0,
        materialsRemaining: 0,
        materialsVariancePct: 0,
        trueTotalBudget: 0,
        trueTotalCost: 0,
        trueRemaining: 0,
      },
    };
  }

  // Fetch all line items with contractor info and parentLineItemId
  const rawLineItems: LineItemRow[] = await db
    .select({
      id: lineItemsTable.id,
      jobId: lineItemsTable.jobId,
      parentLineItemId: lineItemsTable.parentLineItemId,
      trade: lineItemsTable.trade,
      description: lineItemsTable.description,
      totalBudgeted: lineItemsTable.totalBudgeted,
      materialsTotal: lineItemsTable.materialsTotal,
      constructionMaterialsPurchaserType: lineItemsTable.constructionMaterialsPurchaserType,
      designMaterialsTotal: lineItemsTable.designMaterialsTotal,
      designMaterialsPurchaserType: lineItemsTable.designMaterialsPurchaserType,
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

  // Fetch materials spending per job
  const materialsSpendingRows = await db
    .select({
      jobId: materialsSpendingTable.jobId,
      total: sql<string>`coalesce(sum(${materialsSpendingTable.amount}::numeric), 0)`,
    })
    .from(materialsSpendingTable)
    .where(inArray(materialsSpendingTable.jobId, jobIds))
    .groupBy(materialsSpendingTable.jobId);

  const materialsSpentByJob: Record<number, number> = {};
  for (const row of materialsSpendingRows) {
    materialsSpentByJob[row.jobId] = parseFloat(row.total);
  }

  if (rawLineItems.length === 0) {
    const jobs = await db.select().from(jobsTable).where(inArray(jobsTable.id, jobIds));
    const emptyTotals = computeTotals([]);
    return {
      jobs: jobs.map((j) => {
        const materialsSpent = materialsSpentByJob[j.id] ?? 0;
        return {
          id: j.id,
          address: j.address,
          status: j.status,
          lineItems: [],
          jobTotals: {
            ...emptyTotals,
            totalMaterialsBudget: 0,
            totalMaterialsSpent: materialsSpent,
            materialsRemaining: -materialsSpent,
            materialsVariancePct: 0,
            trueTotalBudget: 0,
            trueTotalCost: materialsSpent,
            trueRemaining: -materialsSpent,
          },
        };
      }),
      portfolioTotals: {
        ...emptyTotals,
        totalMaterialsBudget: 0,
        totalMaterialsSpent: Object.values(materialsSpentByJob).reduce((s, v) => s + v, 0),
        materialsRemaining: 0,
        materialsVariancePct: 0,
        trueTotalBudget: 0,
        trueTotalCost: 0,
        trueRemaining: 0,
      },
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

  type CoByCostType = { total: number; laborCOTotal: number; constructionMaterialsCOTotal: number; designMaterialsCOTotal: number; generalCOTotal: number };
  let coTotalByLI: Record<number, CoByCostType> = {};
  let coDetailsByLI: Record<number, CODetail[]> = {};
  let drawnByLI: Record<number, number> = {};

  if (leafItemIds.length > 0) {
    // Batch: approved CO totals per leaf line item grouped by costType
    const coRows = await db
      .select({
        lineItemId: changeOrdersTable.lineItemId,
        costType: changeOrdersTable.costType,
        total: sql<string>`coalesce(sum(${changeOrdersTable.amountRequested}::numeric), 0)`,
      })
      .from(changeOrdersTable)
      .where(
        and(
          inArray(changeOrdersTable.lineItemId, leafItemIds),
          eq(changeOrdersTable.status, "approved")
        )
      )
      .groupBy(changeOrdersTable.lineItemId, changeOrdersTable.costType);

    for (const row of coRows) {
      if (row.lineItemId === null) continue;
      const lid = row.lineItemId;
      if (!coTotalByLI[lid]) coTotalByLI[lid] = { total: 0, laborCOTotal: 0, constructionMaterialsCOTotal: 0, designMaterialsCOTotal: 0, generalCOTotal: 0 };
      const amt = parseFloat(row.total);
      coTotalByLI[lid].total += amt;
      if (row.costType === "labor") coTotalByLI[lid].laborCOTotal += amt;
      else if (row.costType === "constructionMaterials") coTotalByLI[lid].constructionMaterialsCOTotal += amt;
      else if (row.costType === "designMaterials") coTotalByLI[lid].designMaterialsCOTotal += amt;
      else coTotalByLI[lid].generalCOTotal += amt;
    }

    // Batch: individual approved CO details per leaf line item
    const coDetailRows = await db
      .select({
        id: changeOrdersTable.id,
        lineItemId: changeOrdersTable.lineItemId,
        amountRequested: changeOrdersTable.amountRequested,
        rootCauseCategory: changeOrdersTable.rootCauseCategory,
        pmExplanation: changeOrdersTable.pmExplanation,
      })
      .from(changeOrdersTable)
      .where(
        and(
          inArray(changeOrdersTable.lineItemId, leafItemIds),
          eq(changeOrdersTable.status, "approved")
        )
      )
      .orderBy(changeOrdersTable.id);

    for (const row of coDetailRows) {
      if (row.lineItemId === null) continue;
      const lid = row.lineItemId;
      if (!coDetailsByLI[lid]) coDetailsByLI[lid] = [];
      coDetailsByLI[lid].push({
        id: row.id,
        amount: parseFloat(row.amountRequested),
        rootCauseCategory: row.rootCauseCategory,
        pmExplanation: row.pmExplanation,
      });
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
        laborTotal: 0,
        materialsTotal: 0,
        constructionMaterialsNeumannTotal: 0,
        constructionMaterialsContractorTotal: 0,
        designMaterialsTotal: 0,
        designMaterialsNeumannTotal: 0,
        designMaterialsContractorTotal: 0,
        approvedChangeOrderTotal: 0,
        laborCOTotal: 0,
        constructionMaterialsCOTotal: 0,
        designMaterialsCOTotal: 0,
        generalCOTotal: 0,
        totalAuthorized: 0,
        totalDrawn: 0,
        remaining: 0,
        percentDrawn: 0,
        isParent: true,
        wasMissingFromSow: li.wasMissingFromSow,
        postSowAddition: li.postSowAddition,
        changeOrders: [],
        children: [],
      });
    } else {
      const totalBudgeted = parseFloat(li.totalBudgeted);
      const constrTotal = li.materialsTotal != null ? parseFloat(li.materialsTotal) : 0;
      const desTotal = li.designMaterialsTotal != null ? parseFloat(li.designMaterialsTotal) : 0;
      const matTotal = constrTotal + desTotal;
      const laborTotal = totalBudgeted - matTotal;

      // Construction materials Neumann vs Contractor split
      const constrIsNeumann = li.constructionMaterialsPurchaserType !== "contractor";
      const constructionMaterialsNeumannTotal = constrIsNeumann ? constrTotal : 0;
      const constructionMaterialsContractorTotal = constrIsNeumann ? 0 : constrTotal;

      // Design materials Neumann vs Contractor split
      const desIsNeumann = li.designMaterialsPurchaserType !== "contractor";
      const designMaterialsNeumannTotal = desIsNeumann ? desTotal : 0;
      const designMaterialsContractorTotal = desIsNeumann ? 0 : desTotal;

      const coData = coTotalByLI[li.id] ?? { total: 0, laborCOTotal: 0, constructionMaterialsCOTotal: 0, designMaterialsCOTotal: 0, generalCOTotal: 0 };
      const approvedChangeOrderTotal = coData.total;
      const laborCOTotal = coData.laborCOTotal;
      const constructionMaterialsCOTotal = coData.constructionMaterialsCOTotal;
      const designMaterialsCOTotal = coData.designMaterialsCOTotal;
      const generalCOTotal = coData.generalCOTotal;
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
        laborTotal,
        materialsTotal: matTotal,
        constructionMaterialsNeumannTotal,
        constructionMaterialsContractorTotal,
        designMaterialsTotal: desTotal,
        designMaterialsNeumannTotal,
        designMaterialsContractorTotal,
        approvedChangeOrderTotal,
        laborCOTotal,
        constructionMaterialsCOTotal,
        designMaterialsCOTotal,
        generalCOTotal,
        totalAuthorized,
        totalDrawn,
        remaining,
        percentDrawn,
        isParent: false,
        wasMissingFromSow: li.wasMissingFromSow,
        postSowAddition: li.postSowAddition,
        changeOrders: coDetailsByLI[li.id] ?? [],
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
      item.laborTotal = childTotals.laborTotal;
      item.materialsTotal = childTotals.materialsTotal;
      item.constructionMaterialsNeumannTotal = childTotals.constructionMaterialsNeumannTotal;
      item.constructionMaterialsContractorTotal = childTotals.constructionMaterialsContractorTotal;
      item.designMaterialsTotal = childTotals.designMaterialsTotal;
      item.designMaterialsNeumannTotal = childTotals.designMaterialsNeumannTotal;
      item.designMaterialsContractorTotal = childTotals.designMaterialsContractorTotal;
      item.approvedChangeOrderTotal = childTotals.approvedChangeOrderTotal;
      item.laborCOTotal = childTotals.laborCOTotal;
      item.constructionMaterialsCOTotal = childTotals.constructionMaterialsCOTotal;
      item.designMaterialsCOTotal = childTotals.designMaterialsCOTotal;
      item.generalCOTotal = childTotals.generalCOTotal;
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

  function buildJobTotalsWithMaterials(leafItems: BudgetLineItem[], jobId: number) {
    const base = computeTotals(leafItems);
    const totalMaterialsBudget = base.materialsTotal;
    const totalMaterialsSpent = materialsSpentByJob[jobId] ?? 0;
    const materialsRemaining = totalMaterialsBudget - totalMaterialsSpent;
    const materialsVariancePct = totalMaterialsBudget > 0
      ? parseFloat(((totalMaterialsSpent / totalMaterialsBudget) * 100).toFixed(1))
      : 0;
    const trueTotalBudget = base.laborTotal + totalMaterialsBudget;
    const trueTotalCost = base.totalDrawn + totalMaterialsSpent;
    const trueRemaining = trueTotalBudget - trueTotalCost;
    return {
      ...base,
      totalMaterialsBudget,
      totalMaterialsSpent,
      materialsRemaining,
      materialsVariancePct,
      trueTotalBudget,
      trueTotalCost,
      trueRemaining,
    };
  }

  const jobResults = jobs.map((j) => {
    const items = byJob[j.id] ?? [];
    const leafForJob = allLeafEnriched.filter((li) => li.jobId === j.id);
    return {
      id: j.id,
      address: j.address,
      status: j.status,
      lineItems: items,
      constructionMaterialsActuals: parseFloat(j.constructionMaterialsActuals ?? "0"),
      designMaterialsActuals: parseFloat(j.designMaterialsActuals ?? "0"),
      jobTotals: buildJobTotalsWithMaterials(leafForJob, j.id),
    };
  });

  // Portfolio totals
  const baseTotals = computeTotals(allLeafEnriched);
  const portfolioMaterialsBudget = baseTotals.materialsTotal;
  const portfolioMaterialsSpent = Object.values(materialsSpentByJob).reduce((s, v) => s + v, 0);
  const portfolioMaterialsRemaining = portfolioMaterialsBudget - portfolioMaterialsSpent;
  const portfolioMaterialsVariancePct = portfolioMaterialsBudget > 0
    ? parseFloat(((portfolioMaterialsSpent / portfolioMaterialsBudget) * 100).toFixed(1))
    : 0;
  const portfolioTrueTotalBudget = baseTotals.laborTotal + portfolioMaterialsBudget;
  const portfolioTrueTotalCost = baseTotals.totalDrawn + portfolioMaterialsSpent;
  const portfolioTrueRemaining = portfolioTrueTotalBudget - portfolioTrueTotalCost;

  const portfolioTotals = {
    ...baseTotals,
    totalMaterialsBudget: portfolioMaterialsBudget,
    totalMaterialsSpent: portfolioMaterialsSpent,
    materialsRemaining: portfolioMaterialsRemaining,
    materialsVariancePct: portfolioMaterialsVariancePct,
    trueTotalBudget: portfolioTrueTotalBudget,
    trueTotalCost: portfolioTrueTotalCost,
    trueRemaining: portfolioTrueRemaining,
  };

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

// PATCH /api/budget-tracker/:jobId/materials-actuals — update materials actuals for a job
router.patch(
  "/:jobId/materials-actuals",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const jobId = parseInt(req.params.jobId);
    if (isNaN(jobId)) { res.status(400).json({ error: "Invalid job id" }); return; }
    const { constructionMaterialsActuals, designMaterialsActuals } = req.body as {
      constructionMaterialsActuals?: number;
      designMaterialsActuals?: number;
    };
    const updates: Record<string, string> = {};
    if (constructionMaterialsActuals !== undefined) updates.constructionMaterialsActuals = String(constructionMaterialsActuals);
    if (designMaterialsActuals !== undefined) updates.designMaterialsActuals = String(designMaterialsActuals);
    if (Object.keys(updates).length === 0) { res.status(400).json({ error: "No fields to update" }); return; }
    await db.update(jobsTable).set(updates).where(eq(jobsTable.id, jobId));
    res.json({ ok: true });
  }
);

export default router;
