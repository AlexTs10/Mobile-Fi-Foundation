import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  jobsTable,
  lineItemsTable,
  changeOrdersTable,
  usersTable,
} from "@workspace/db/schema";
import { eq, inArray, and } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

type VarianceLineItem = {
  id: number;
  trade: string;
  description: string;
  contractorName: string | null;
  originalQuotedAmount: number | null;
  approvedAmount: number;
  postSowReason: string | null;
  addedHow: "contractor_request" | "admin_added" | "post_sow_addition";
};

type VarianceChangeOrder = {
  id: number;
  trade: string;
  description: string;
  amount: number;
  pmExplanation: string | null;
  adminInitiated: boolean;
};

type JobVariance = {
  jobId: number;
  jobAddress: string;
  jobStatus: string;
  originalSowTotal: number;
  approvedChangeOrdersTotal: number;
  missingLineItemsTotal: number;
  totalAuthorized: number;
  variance: number;
  variancePercent: number;
  missingLineItems: VarianceLineItem[];
  changeOrders: VarianceChangeOrder[];
};

async function buildVarianceForJobs(jobIds: number[]): Promise<JobVariance[]> {
  if (jobIds.length === 0) return [];

  const jobs = await db
    .select({ id: jobsTable.id, address: jobsTable.address, status: jobsTable.status })
    .from(jobsTable)
    .where(inArray(jobsTable.id, jobIds))
    .orderBy(jobsTable.id);

  const allLineItems = await db
    .select({
      id: lineItemsTable.id,
      jobId: lineItemsTable.jobId,
      trade: lineItemsTable.trade,
      description: lineItemsTable.description,
      totalBudgeted: lineItemsTable.totalBudgeted,
      wasMissingFromSow: lineItemsTable.wasMissingFromSow,
      originalQuotedAmount: lineItemsTable.originalQuotedAmount,
      postSowAddition: lineItemsTable.postSowAddition,
      postSowReason: lineItemsTable.postSowReason,
      addedByUserId: lineItemsTable.addedByUserId,
      assignedToUserId: lineItemsTable.assignedToUserId,
      parentLineItemId: lineItemsTable.parentLineItemId,
      contractorName: usersTable.name,
    })
    .from(lineItemsTable)
    .leftJoin(usersTable, eq(usersTable.id, lineItemsTable.assignedToUserId))
    .where(inArray(lineItemsTable.jobId, jobIds));

  const approvedCOs = await db
    .select({
      id: changeOrdersTable.id,
      jobId: changeOrdersTable.jobId,
      trade: changeOrdersTable.trade,
      description: changeOrdersTable.description,
      amountRequested: changeOrdersTable.amountRequested,
      pmExplanation: changeOrdersTable.pmExplanation,
      adminInitiated: changeOrdersTable.adminInitiated,
    })
    .from(changeOrdersTable)
    .where(
      and(
        inArray(changeOrdersTable.jobId, jobIds),
        eq(changeOrdersTable.status, "approved")
      )
    );

  const result: JobVariance[] = jobs.map((job) => {
    const jobLineItems = allLineItems.filter((li) => li.jobId === job.id);
    const jobCOs = approvedCOs.filter((co) => co.jobId === job.id);

    const originalSowTotal = jobLineItems
      .filter((li) => !li.wasMissingFromSow)
      .reduce((s, li) => s + parseFloat(li.totalBudgeted), 0);

    // Only leaf items (with a parent) count as "missing from SOW" — trade group headers are excluded
    const missingLineItemsTotal = jobLineItems
      .filter((li) => li.wasMissingFromSow && li.parentLineItemId !== null)
      .reduce((s, li) => s + parseFloat(li.totalBudgeted), 0);

    const approvedChangeOrdersTotal = jobCOs.reduce(
      (s, co) => s + parseFloat(co.amountRequested),
      0
    );

    const totalAuthorized = originalSowTotal + missingLineItemsTotal + approvedChangeOrdersTotal;
    const variance = totalAuthorized - originalSowTotal;
    const variancePercent =
      originalSowTotal > 0
        ? parseFloat(((variance / originalSowTotal) * 100).toFixed(1))
        : 0;

    const missingLineItems: VarianceLineItem[] = jobLineItems
      .filter((li) => li.wasMissingFromSow && li.parentLineItemId !== null)
      .map((li) => ({
        id: li.id,
        trade: li.trade,
        description: li.description,
        contractorName: li.contractorName,
        originalQuotedAmount: li.originalQuotedAmount ? parseFloat(li.originalQuotedAmount) : null,
        approvedAmount: parseFloat(li.totalBudgeted),
        postSowReason: li.postSowReason,
        addedHow: li.postSowAddition
          ? ("post_sow_addition" as const)
          : li.addedByUserId
          ? ("admin_added" as const)
          : ("contractor_request" as const),
      }));

    const changeOrders: VarianceChangeOrder[] = jobCOs.map((co) => ({
      id: co.id,
      trade: co.trade,
      description: co.description,
      amount: parseFloat(co.amountRequested),
      pmExplanation: co.pmExplanation,
      adminInitiated: co.adminInitiated,
    }));

    return {
      jobId: job.id,
      jobAddress: job.address,
      jobStatus: job.status,
      originalSowTotal,
      approvedChangeOrdersTotal,
      missingLineItemsTotal,
      totalAuthorized,
      variance,
      variancePercent,
      missingLineItems,
      changeOrders,
    };
  });

  return result.sort((a, b) => b.variancePercent - a.variancePercent);
}

// GET /api/variance — all jobs, pm/ops/owner only
router.get(
  "/",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (_req, res) => {
    const allJobs = await db.select({ id: jobsTable.id }).from(jobsTable);
    const result = await buildVarianceForJobs(allJobs.map((j) => j.id));
    res.json(result);
  }
);

// GET /api/variance/:jobId — single job, pm/ops/owner only
router.get(
  "/:jobId",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const jobId = parseInt(req.params.jobId);
    if (isNaN(jobId)) { res.status(400).json({ error: "Invalid job id" }); return; }

    const [job] = await db
      .select({ id: jobsTable.id })
      .from(jobsTable)
      .where(eq(jobsTable.id, jobId))
      .limit(1);

    if (!job) {
      res.status(404).json({ error: "Job not found" });
      return;
    }

    const result = await buildVarianceForJobs([jobId]);
    res.json(result[0] ?? null);
  }
);

export default router;
