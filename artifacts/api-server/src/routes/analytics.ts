import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  usersTable,
  jobsTable,
  lineItemsTable,
  changeOrdersTable,
  drawRequestsTable,
  drawRequestLineItemsTable,
  missingLineItemRequestsTable,
  vendorPaymentRequestsTable,
  jobCostPerSqftTable,
} from "@workspace/db/schema";
import { eq, and, inArray, gte, sql, isNotNull } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

// ─── helpers ───────────────────────────────────────────────────────────────

function periodStart(period: string): Date | null {
  const now = new Date();
  if (period === "3m") return new Date(now.setMonth(now.getMonth() - 3));
  if (period === "6m") return new Date(now.setMonth(now.getMonth() - 6));
  if (period === "12m") return new Date(now.setFullYear(now.getFullYear() - 1));
  return null;
}

function monthKey(d: Date | string) {
  const dt = typeof d === "string" ? new Date(d) : d;
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`;
}

// ─── GET /api/analytics/scorecards ─────────────────────────────────────────
router.get(
  "/scorecards",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const contractorId = req.query.contractorId
      ? parseInt(req.query.contractorId as string)
      : null;

    // All contractors (or one)
    const contractors = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        companyName: usersTable.companyName,
        username: usersTable.username,
      })
      .from(usersTable)
      .where(
        contractorId
          ? and(eq(usersTable.role, "contractor"), eq(usersTable.id, contractorId))
          : eq(usersTable.role, "contractor")
      );

    if (contractors.length === 0) {
      res.json([]);
      return;
    }

    const contractorIds = contractors.map((c) => c.id);

    // All line items assigned to any of these contractors (leaf items only — parent items have no direct budget meaning)
    const lineItems = await db
      .select({
        id: lineItemsTable.id,
        jobId: lineItemsTable.jobId,
        trade: lineItemsTable.trade,
        description: lineItemsTable.description,
        totalBudgeted: lineItemsTable.totalBudgeted,
        assignedToUserId: lineItemsTable.assignedToUserId,
        wasMissingFromSow: lineItemsTable.wasMissingFromSow,
        parentLineItemId: lineItemsTable.parentLineItemId,
        createdAt: lineItemsTable.createdAt,
      })
      .from(lineItemsTable)
      .where(inArray(lineItemsTable.assignedToUserId, contractorIds));

    // Draw requests submitted by these contractors
    const drawRequests = await db
      .select({
        id: drawRequestsTable.id,
        jobId: drawRequestsTable.jobId,
        submittedByUserId: drawRequestsTable.submittedByUserId,
        status: drawRequestsTable.status,
        totalAmount: drawRequestsTable.totalAmount,
        createdAt: drawRequestsTable.createdAt,
      })
      .from(drawRequestsTable)
      .where(inArray(drawRequestsTable.submittedByUserId, contractorIds));

    // Draw request line items — for paid amounts on their assigned line items
    const lineItemIds = lineItems.map((li) => li.id);
    const drLineItems =
      lineItemIds.length > 0
        ? await db
            .select({
              drawRequestId: drawRequestLineItemsTable.drawRequestId,
              lineItemId: drawRequestLineItemsTable.lineItemId,
              dollarAmount: drawRequestLineItemsTable.dollarAmount,
              approvedAmount: drawRequestLineItemsTable.approvedAmount,
              percentRequested: drawRequestLineItemsTable.percentRequested,
              approvalStatus: drawRequestLineItemsTable.approvalStatus,
            })
            .from(drawRequestLineItemsTable)
            .where(inArray(drawRequestLineItemsTable.lineItemId, lineItemIds))
        : [];

    // Change orders for these contractors
    const changeOrders = await db
      .select({
        id: changeOrdersTable.id,
        jobId: changeOrdersTable.jobId,
        jobAddress: jobsTable.address,
        jobCreatedAt: jobsTable.createdAt,
        requestedByUserId: changeOrdersTable.requestedByUserId,
        amountRequested: changeOrdersTable.amountRequested,
        trade: changeOrdersTable.trade,
        description: changeOrdersTable.description,
        status: changeOrdersTable.status,
        pmExplanation: changeOrdersTable.pmExplanation,
        adminInitiated: changeOrdersTable.adminInitiated,
        createdAt: changeOrdersTable.createdAt,
      })
      .from(changeOrdersTable)
      .innerJoin(jobsTable, eq(jobsTable.id, changeOrdersTable.jobId))
      .where(inArray(changeOrdersTable.requestedByUserId, contractorIds));

    // Missing line item requests for these contractors
    const missingRequests = await db
      .select({
        id: missingLineItemRequestsTable.id,
        jobId: missingLineItemRequestsTable.jobId,
        jobAddress: jobsTable.address,
        requestedByUserId: missingLineItemRequestsTable.requestedByUserId,
        trade: missingLineItemRequestsTable.trade,
        description: missingLineItemRequestsTable.description,
        quotedAmount: missingLineItemRequestsTable.quotedAmount,
        pmAdjustedAmount: missingLineItemRequestsTable.pmAdjustedAmount,
        status: missingLineItemRequestsTable.status,
        createdAt: missingLineItemRequestsTable.createdAt,
      })
      .from(missingLineItemRequestsTable)
      .innerJoin(jobsTable, eq(jobsTable.id, missingLineItemRequestsTable.jobId))
      .where(inArray(missingLineItemRequestsTable.requestedByUserId, contractorIds));

    // All jobs (for address lookup)
    const jobIds = [...new Set([
      ...lineItems.map((li) => li.jobId),
      ...drawRequests.map((dr) => dr.jobId),
      ...changeOrders.map((co) => co.jobId),
      ...missingRequests.map((mr) => mr.jobId),
    ])];

    const jobs =
      jobIds.length > 0
        ? await db
            .select({
              id: jobsTable.id,
              address: jobsTable.address,
              createdAt: jobsTable.createdAt,
            })
            .from(jobsTable)
            .where(inArray(jobsTable.id, jobIds))
        : [];

    const jobById = Object.fromEntries(jobs.map((j) => [j.id, j]));
    const drById = Object.fromEntries(drawRequests.map((dr) => [dr.id, dr]));

    // Build scorecard per contractor
    const result = contractors.map((contractor) => {
      const cId = contractor.id;

      // Line items assigned to this contractor
      const myLineItems = lineItems.filter((li) => li.assignedToUserId === cId);

      // Jobs where they have line items
      const myJobIds = [...new Set(myLineItems.map((li) => li.jobId))];

      // Budget: sum of totalBudgeted for their assigned line items (original, non-missing)
      const totalBudgeted = myLineItems
        .filter((li) => !li.wasMissingFromSow)
        .reduce((s, li) => s + parseFloat(li.totalBudgeted), 0);

      // Total paid: sum of approvedAmount on draw_request_line_items for their line items
      // where the draw request is approved or paid
      const myLineItemIds = new Set(myLineItems.map((li) => li.id));
      const myDrLineItems = drLineItems.filter((dl) => myLineItemIds.has(dl.lineItemId));
      const paidDrLineItems = myDrLineItems.filter((dl) => {
        const dr = drById[dl.drawRequestId];
        return dr && (dr.status === "approved" || dr.status === "paid");
      });
      const totalPaid = paidDrLineItems.reduce(
        (s, dl) => s + parseFloat(dl.approvedAmount ?? dl.dollarAmount),
        0
      );
      const budgetVariancePct = totalBudgeted > 0
        ? ((totalPaid - totalBudgeted) / totalBudgeted) * 100
        : 0;

      // Change orders for this contractor
      const myCOs = changeOrders.filter((co) => co.requestedByUserId === cId);
      const coRate = myJobIds.length > 0 ? myCOs.length / myJobIds.length : 0;

      // Missing line item requests for this contractor
      const myMRs = missingRequests.filter((mr) => mr.requestedByUserId === cId);
      const mrRate = myJobIds.length > 0 ? myMRs.length / myJobIds.length : 0;

      // Draw request stats
      const myDrawRequests = drawRequests.filter((dr) => dr.submittedByUserId === cId);
      const approvedDRs = myDrawRequests.filter((dr) => dr.status === "approved" || dr.status === "paid");
      const rejectedDRs = myDrawRequests.filter((dr) => dr.status === "rejected");
      const drRejectionRate = myDrawRequests.length > 0
        ? (rejectedDRs.length / myDrawRequests.length) * 100
        : 0;

      // Average percent requested per draw submission
      const myDrLineItemsByDr: Record<number, typeof drLineItems> = {};
      for (const dl of myDrLineItems) {
        if (!myDrLineItemsByDr[dl.drawRequestId]) myDrLineItemsByDr[dl.drawRequestId] = [];
        myDrLineItemsByDr[dl.drawRequestId].push(dl);
      }
      const avgPercentPerDraw = myDrawRequests.length > 0
        ? myDrawRequests.reduce((sum, dr) => {
            const items = myDrLineItemsByDr[dr.id] ?? [];
            const avg = items.length > 0
              ? items.reduce((s, dl) => s + parseFloat(dl.percentRequested), 0) / items.length
              : 0;
            return sum + avg;
          }, 0) / myDrawRequests.length
        : 0;

      // Per job breakdown for bar chart (budgeted vs paid per job)
      const jobBreakdown = myJobIds.map((jId) => {
        const job = jobById[jId];
        const jobLineItems = myLineItems.filter(
          (li) => li.jobId === jId && !li.wasMissingFromSow
        );
        const jBudgeted = jobLineItems.reduce(
          (s, li) => s + parseFloat(li.totalBudgeted),
          0
        );
        const jLineItemIds = new Set(jobLineItems.map((li) => li.id));
        const jPaidDrLineItems = paidDrLineItems.filter((dl) =>
          jLineItemIds.has(dl.lineItemId)
        );
        const jPaid = jPaidDrLineItems.reduce(
          (s, dl) => s + parseFloat(dl.approvedAmount ?? dl.dollarAmount),
          0
        );
        return {
          jobId: jId,
          jobAddress: job?.address ?? `Job #${jId}`,
          budgeted: jBudgeted,
          paid: jPaid,
          createdAt: job?.createdAt?.toISOString() ?? "",
        };
      }).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      // CO summary by job
      const coBudget = myCOs.reduce((s, co) => {
        if (co.status === "approved") return s + parseFloat(co.amountRequested);
        return s;
      }, 0);

      // Trade frequency for missing items
      const tradeCounts: Record<string, number> = {};
      for (const mr of myMRs) {
        tradeCounts[mr.trade] = (tradeCounts[mr.trade] ?? 0) + 1;
      }
      const topMissingTrades = Object.entries(tradeCounts)
        .sort((a, b) => b[1] - a[1])
        .map(([trade, count]) => ({ trade, count }));

      // Overall rating
      let ratingScore = 0;
      if (budgetVariancePct > 10) ratingScore += 2;
      else if (budgetVariancePct > 0) ratingScore += 1;
      if (coRate > 2) ratingScore += 2;
      else if (coRate > 1) ratingScore += 1;
      if (mrRate > 2) ratingScore += 2;
      else if (mrRate > 1) ratingScore += 1;
      const overallRating: "green" | "yellow" | "red" =
        ratingScore >= 4 ? "red" : ratingScore >= 2 ? "yellow" : "green";

      return {
        contractorId: cId,
        name: contractor.name,
        companyName: contractor.companyName,
        username: contractor.username,
        jobCount: myJobIds.length,
        totalBudgeted,
        totalPaid,
        budgetVariancePct,
        coRate,
        mrRate,
        overallRating,
        // detailed
        changeOrders: myCOs.map((co) => ({
          id: co.id,
          jobId: co.jobId,
          jobAddress: co.jobAddress,
          trade: co.trade,
          description: co.description,
          amount: parseFloat(co.amountRequested),
          status: co.status,
          pmExplanation: co.pmExplanation,
          adminInitiated: co.adminInitiated,
          createdAt: co.createdAt?.toISOString() ?? "",
        })),
        missingRequests: myMRs.map((mr) => ({
          id: mr.id,
          jobId: mr.jobId,
          jobAddress: mr.jobAddress,
          trade: mr.trade,
          description: mr.description,
          quotedAmount: parseFloat(mr.quotedAmount),
          pmAdjustedAmount: mr.pmAdjustedAmount ? parseFloat(mr.pmAdjustedAmount) : null,
          status: mr.status,
          createdAt: mr.createdAt?.toISOString() ?? "",
        })),
        drawRequests: myDrawRequests.map((dr) => ({
          id: dr.id,
          jobId: dr.jobId,
          status: dr.status,
          totalAmount: parseFloat(dr.totalAmount),
          createdAt: dr.createdAt?.toISOString() ?? "",
        })),
        drawStats: {
          total: myDrawRequests.length,
          approved: approvedDRs.length,
          rejected: rejectedDRs.length,
          pending: myDrawRequests.filter((dr) => dr.status === "pending").length,
          rejectionRatePct: drRejectionRate,
          avgPercentPerDraw,
          avgDrawsPerJob: myJobIds.length > 0 ? myDrawRequests.length / myJobIds.length : 0,
        },
        coStats: {
          total: myCOs.length,
          approved: myCOs.filter((co) => co.status === "approved").length,
          rejected: myCOs.filter((co) => co.status === "rejected").length,
          approvalRatePct:
            myCOs.length > 0
              ? (myCOs.filter((co) => co.status === "approved").length / myCOs.length) * 100
              : 0,
          totalApprovedValue: coBudget,
          avgAmount:
            myCOs.length > 0
              ? myCOs.reduce((s, co) => s + parseFloat(co.amountRequested), 0) / myCOs.length
              : 0,
          avgPerJob: coRate,
        },
        mrStats: {
          total: myMRs.length,
          approved: myMRs.filter((mr) => mr.status === "approved").length,
          rejected: myMRs.filter((mr) => mr.status === "rejected").length,
          avgPerJob: mrRate,
          topTrades: topMissingTrades,
        },
        budgetPercentBreakdown: {
          underBudget: jobBreakdown.filter(
            (j) => j.budgeted > 0 && j.paid < j.budgeted
          ).length,
          atBudget: jobBreakdown.filter((j) => j.paid === j.budgeted).length,
          overBudget: jobBreakdown.filter(
            (j) => j.budgeted > 0 && j.paid > j.budgeted
          ).length,
        },
        jobBreakdown,
      };
    });

    res.json(result);
  }
);

// ─── GET /api/analytics/portfolio-trends?period=3m|6m|12m|all&status=... ─────────────
router.get(
  "/portfolio-trends",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const period = (req.query.period as string) ?? "all";
    const status = (req.query.status as string) ?? undefined;
    const since = periodStart(period);

    // Build conditions array
    const conditions: any[] = [];
    if (since) {
      conditions.push(gte(jobsTable.createdAt, since));
    }
    if (status && status !== "all") {
      conditions.push(eq(jobsTable.status, status));
    }

    // All jobs (optionally filtered by date and status)
    const jobs = conditions.length > 0
      ? await db
          .select({ id: jobsTable.id, address: jobsTable.address, createdAt: jobsTable.createdAt })
          .from(jobsTable)
          .where(and(...conditions))
      : await db
          .select({ id: jobsTable.id, address: jobsTable.address, createdAt: jobsTable.createdAt })
          .from(jobsTable);

    if (jobs.length === 0) {
      res.json({
        period,
        jobCount: 0,
        totalBudgeted: 0,
        totalAuthorized: 0,
        totalVariancePct: 0,
        avgVariancePerJob: 0,
        jobVarianceSeries: [],
        coByMonth: [],
        mrByMonth: [],
        contractorSpend: [],
        vendorByMonth: [],
      });
      return;
    }

    const jobIds = jobs.map((j) => j.id);

    // Line items for these jobs
    const lineItems = await db
      .select({
        id: lineItemsTable.id,
        jobId: lineItemsTable.jobId,
        totalBudgeted: lineItemsTable.totalBudgeted,
        wasMissingFromSow: lineItemsTable.wasMissingFromSow,
        assignedToUserId: lineItemsTable.assignedToUserId,
      })
      .from(lineItemsTable)
      .where(inArray(lineItemsTable.jobId, jobIds));

    // Approved change orders for these jobs
    const approvedCOs = await db
      .select({
        id: changeOrdersTable.id,
        jobId: changeOrdersTable.jobId,
        amountRequested: changeOrdersTable.amountRequested,
        createdAt: changeOrdersTable.createdAt,
      })
      .from(changeOrdersTable)
      .where(
        and(
          inArray(changeOrdersTable.jobId, jobIds),
          eq(changeOrdersTable.status, "approved")
        )
      );

    // ALL change orders (for monthly trend)
    const allCOs = since
      ? await db
          .select({
            id: changeOrdersTable.id,
            jobId: changeOrdersTable.jobId,
            amountRequested: changeOrdersTable.amountRequested,
            createdAt: changeOrdersTable.createdAt,
          })
          .from(changeOrdersTable)
          .where(
            and(
              inArray(changeOrdersTable.jobId, jobIds),
              gte(changeOrdersTable.createdAt, since)
            )
          )
      : await db
          .select({
            id: changeOrdersTable.id,
            jobId: changeOrdersTable.jobId,
            amountRequested: changeOrdersTable.amountRequested,
            createdAt: changeOrdersTable.createdAt,
          })
          .from(changeOrdersTable)
          .where(inArray(changeOrdersTable.jobId, jobIds));

    // Missing line item requests
    const allMRs = since
      ? await db
          .select({
            id: missingLineItemRequestsTable.id,
            jobId: missingLineItemRequestsTable.jobId,
            quotedAmount: missingLineItemRequestsTable.quotedAmount,
            createdAt: missingLineItemRequestsTable.createdAt,
          })
          .from(missingLineItemRequestsTable)
          .where(
            and(
              inArray(missingLineItemRequestsTable.jobId, jobIds),
              gte(missingLineItemRequestsTable.createdAt, since)
            )
          )
      : await db
          .select({
            id: missingLineItemRequestsTable.id,
            jobId: missingLineItemRequestsTable.jobId,
            quotedAmount: missingLineItemRequestsTable.quotedAmount,
            createdAt: missingLineItemRequestsTable.createdAt,
          })
          .from(missingLineItemRequestsTable)
          .where(inArray(missingLineItemRequestsTable.jobId, jobIds));

    // Paid draw requests for contractor spend distribution
    const paidDRs = await db
      .select({
        submittedByUserId: drawRequestsTable.submittedByUserId,
        totalAmount: drawRequestsTable.totalAmount,
        contractorName: usersTable.name,
      })
      .from(drawRequestsTable)
      .innerJoin(usersTable, eq(usersTable.id, drawRequestsTable.submittedByUserId))
      .where(
        and(
          inArray(drawRequestsTable.jobId, jobIds),
          inArray(drawRequestsTable.status, ["approved", "paid"])
        )
      );

    // Vendor payments
    const vendorPayments = since
      ? await db
          .select({
            amountRequested: vendorPaymentRequestsTable.amountRequested,
            createdAt: vendorPaymentRequestsTable.createdAt,
          })
          .from(vendorPaymentRequestsTable)
          .where(
            and(
              inArray(vendorPaymentRequestsTable.jobId, jobIds),
              gte(vendorPaymentRequestsTable.createdAt, since)
            )
          )
      : await db
          .select({
            amountRequested: vendorPaymentRequestsTable.amountRequested,
            createdAt: vendorPaymentRequestsTable.createdAt,
          })
          .from(vendorPaymentRequestsTable)
          .where(inArray(vendorPaymentRequestsTable.jobId, jobIds));

    // Portfolio budget health
    const jobById = Object.fromEntries(jobs.map((j) => [j.id, j]));
    const jobVarianceSeries = jobs.map((job) => {
      const jLineItems = lineItems.filter((li) => li.jobId === job.id);
      const original = jLineItems
        .filter((li) => !li.wasMissingFromSow)
        .reduce((s, li) => s + parseFloat(li.totalBudgeted), 0);
      const missing = jLineItems
        .filter((li) => li.wasMissingFromSow)
        .reduce((s, li) => s + parseFloat(li.totalBudgeted), 0);
      const coTotal = approvedCOs
        .filter((co) => co.jobId === job.id)
        .reduce((s, co) => s + parseFloat(co.amountRequested), 0);
      const variance = missing + coTotal;
      const variancePct = original > 0 ? (variance / original) * 100 : 0;
      return {
        jobId: job.id,
        jobAddress: job.address,
        budgeted: original,
        authorized: original + variance,
        variancePct,
        month: monthKey(job.createdAt),
        createdAt: job.createdAt.toISOString(),
      };
    }).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const totalBudgeted = jobVarianceSeries.reduce((s, j) => s + j.budgeted, 0);
    const totalAuthorized = jobVarianceSeries.reduce((s, j) => s + j.authorized, 0);
    const totalVariancePct = totalBudgeted > 0
      ? ((totalAuthorized - totalBudgeted) / totalBudgeted) * 100
      : 0;
    const avgVariancePerJob =
      jobs.length > 0 ? totalAuthorized - totalBudgeted / jobs.length : 0;

    // Change orders by month
    const coMonths: Record<string, { count: number; value: number }> = {};
    for (const co of allCOs) {
      const key = monthKey(co.createdAt);
      if (!coMonths[key]) coMonths[key] = { count: 0, value: 0 };
      coMonths[key].count++;
      coMonths[key].value += parseFloat(co.amountRequested);
    }
    const coByMonth = Object.entries(coMonths)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, v]) => ({ month, ...v }));

    // Missing requests by month
    const mrMonths: Record<string, { count: number }> = {};
    for (const mr of allMRs) {
      const key = monthKey(mr.createdAt);
      if (!mrMonths[key]) mrMonths[key] = { count: 0 };
      mrMonths[key].count++;
    }
    const mrByMonth = Object.entries(mrMonths)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, v]) => ({ month, ...v }));

    // Contractor spend distribution
    const contractorSpendMap: Record<number, { name: string; total: number }> = {};
    for (const dr of paidDRs) {
      const uid = dr.submittedByUserId;
      if (!contractorSpendMap[uid]) contractorSpendMap[uid] = { name: dr.contractorName, total: 0 };
      contractorSpendMap[uid].total += parseFloat(dr.totalAmount);
    }
    const contractorSpend = Object.values(contractorSpendMap).sort(
      (a, b) => b.total - a.total
    );

    // Vendor payments by month
    const vMonths: Record<string, { count: number; value: number }> = {};
    for (const vp of vendorPayments) {
      const key = monthKey(vp.createdAt);
      if (!vMonths[key]) vMonths[key] = { count: 0, value: 0 };
      vMonths[key].count++;
      vMonths[key].value += parseFloat(vp.amountRequested);
    }
    const vendorByMonth = Object.entries(vMonths)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, v]) => ({ month, ...v }));

    res.json({
      period,
      jobCount: jobs.length,
      totalBudgeted,
      totalAuthorized,
      totalVariancePct,
      avgVariancePerJob,
      jobVarianceSeries,
      coByMonth,
      mrByMonth,
      contractorSpend,
      vendorByMonth,
    });
  }
);

// ─── GET /api/analytics/trades ─────────────────────────────────────────────
router.get(
  "/trades",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (_req, res) => {
    // All line items (including parentLineItemId so we can separate groups from children)
    const lineItems = await db
      .select({
        id: lineItemsTable.id,
        jobId: lineItemsTable.jobId,
        trade: lineItemsTable.trade,
        totalBudgeted: lineItemsTable.totalBudgeted,
        wasMissingFromSow: lineItemsTable.wasMissingFromSow,
        assignedToUserId: lineItemsTable.assignedToUserId,
        createdAt: lineItemsTable.createdAt,
        jobAddress: jobsTable.address,
        jobCreatedAt: jobsTable.createdAt,
        parentLineItemId: lineItemsTable.parentLineItemId,
        isGroup: lineItemsTable.isGroup,
      })
      .from(lineItemsTable)
      .innerJoin(jobsTable, eq(jobsTable.id, lineItemsTable.jobId));

    // Trade groups = items with isGroup = true (the canonical trade group headers)
    // Old-style items with parentLineItemId = null but isGroup = false are excluded
    const tradeGroups = lineItems.filter((li) => li.isGroup === true && li.parentLineItemId === null);
    const childItems = lineItems.filter((li) => li.parentLineItemId !== null);

    // Map from parent item id → trade name so we can attribute child budgets to the right trade
    const parentTradeMap = new Map(tradeGroups.map((p) => [p.id, p.trade]));

    // All change orders — include the child line item's parentLineItemId so we can
    // resolve COs to their canonical trade group (not the raw item name)
    const changeOrders = await db
      .select({
        id: changeOrdersTable.id,
        jobId: changeOrdersTable.jobId,
        jobAddress: jobsTable.address,
        trade: changeOrdersTable.trade,
        description: changeOrdersTable.description,
        amountRequested: changeOrdersTable.amountRequested,
        status: changeOrdersTable.status,
        pmExplanation: changeOrdersTable.pmExplanation,
        contractorName: usersTable.name,
        requestedByUserId: changeOrdersTable.requestedByUserId,
        createdAt: changeOrdersTable.createdAt,
        childParentId: lineItemsTable.parentLineItemId,
      })
      .from(changeOrdersTable)
      .innerJoin(jobsTable, eq(jobsTable.id, changeOrdersTable.jobId))
      .innerJoin(usersTable, eq(usersTable.id, changeOrdersTable.requestedByUserId))
      .leftJoin(lineItemsTable, eq(lineItemsTable.id, changeOrdersTable.lineItemId));

    // Resolve each CO to the canonical trade group name
    // CO → child line item → parent line item's trade name
    const resolvedCoTrade = (co: { childParentId: number | null; trade: string }) => {
      if (co.childParentId !== null) {
        return parentTradeMap.get(co.childParentId) ?? co.trade;
      }
      return co.trade;
    };

    // All missing line item requests
    const missingRequests = await db
      .select({
        id: missingLineItemRequestsTable.id,
        jobId: missingLineItemRequestsTable.jobId,
        jobAddress: jobsTable.address,
        trade: missingLineItemRequestsTable.trade,
        description: missingLineItemRequestsTable.description,
        quotedAmount: missingLineItemRequestsTable.quotedAmount,
        status: missingLineItemRequestsTable.status,
        contractorName: usersTable.name,
        requestedByUserId: missingLineItemRequestsTable.requestedByUserId,
        createdAt: missingLineItemRequestsTable.createdAt,
      })
      .from(missingLineItemRequestsTable)
      .innerJoin(jobsTable, eq(jobsTable.id, missingLineItemRequestsTable.jobId))
      .innerJoin(usersTable, eq(usersTable.id, missingLineItemRequestsTable.requestedByUserId));

    // Trade set is built exclusively from canonical trade groups.
    // COs and MRs are resolved into existing trade groups — they never add new rows.
    const tradeSet = new Set(tradeGroups.map((p) => p.trade));

    const tradeRows = Array.from(tradeSet).map((trade) => {
      // Jobs that have a trade group with this trade name
      const groupsForTrade = tradeGroups.filter((p) => p.trade === trade);
      const tradeJobIds = [...new Set(groupsForTrade.map((p) => p.jobId))];

      // Budget comes from child items whose parent group belongs to this trade
      const tradeChildren = childItems.filter((li) => {
        const parentTrade = parentTradeMap.get(li.parentLineItemId!);
        return parentTrade === trade && !li.wasMissingFromSow;
      });
      const totalBudgeted = tradeChildren.reduce(
        (s, li) => s + parseFloat(li.totalBudgeted),
        0
      );

      const tradeCOs = changeOrders.filter((co) => resolvedCoTrade(co) === trade);
      const approvedCOs = tradeCOs.filter((co) => co.status === "approved");
      const totalCoValue = approvedCOs.reduce(
        (s, co) => s + parseFloat(co.amountRequested),
        0
      );
      const totalAuthorized = totalBudgeted + totalCoValue;

      const tradeMRs = missingRequests.filter((mr) => mr.trade === trade);

      // Variance percent (across jobs that have this trade)
      const variances = tradeJobIds.map((jId) => {
        const jLineItems = tradeChildren.filter((li) => li.jobId === jId);
        const jBudgeted = jLineItems.reduce((s, li) => s + parseFloat(li.totalBudgeted), 0);
        const jCOs = approvedCOs.filter((co) => co.jobId === jId);
        const jCoValue = jCOs.reduce((s, co) => s + parseFloat(co.amountRequested), 0);
        return jBudgeted > 0 ? (jCoValue / jBudgeted) * 100 : 0;
      });
      const avgVariancePct =
        variances.length > 0
          ? variances.reduce((s, v) => s + v, 0) / variances.length
          : 0;

      const coRatePerJob =
        tradeJobIds.length > 0 ? tradeCOs.length / tradeJobIds.length : 0;
      const mrRatePerJob =
        tradeJobIds.length > 0 ? tradeMRs.length / tradeJobIds.length : 0;

      // Normalize each metric to 0-100 and compute problem score
      // Variance: 0% = 0, 20%+ = 100
      const normVariance = Math.min((avgVariancePct / 20) * 100, 100);
      // CO rate: 0 = 0, 3+ = 100
      const normCO = Math.min((coRatePerJob / 3) * 100, 100);
      // MR rate: 0 = 0, 3+ = 100
      const normMR = Math.min((mrRatePerJob / 3) * 100, 100);
      const problemScore = normVariance * 0.4 + normCO * 0.3 + normMR * 0.3;

      // Per job breakdown
      const jobBreakdown = tradeJobIds.map((jId) => {
        const jLIs = tradeChildren.filter((li) => li.jobId === jId);
        const jBudgeted = jLIs.reduce((s, li) => s + parseFloat(li.totalBudgeted), 0);
        const jCOValue = approvedCOs
          .filter((co) => co.jobId === jId)
          .reduce((s, co) => s + parseFloat(co.amountRequested), 0);
        const jAuthorized = jBudgeted + jCOValue;
        const jVariancePct = jBudgeted > 0 ? (jCOValue / jBudgeted) * 100 : 0;
        const groupInfo = groupsForTrade.find((p) => p.jobId === jId);
        return {
          jobId: jId,
          jobAddress: groupInfo?.jobAddress ?? `Job #${jId}`,
          budgeted: jBudgeted,
          authorized: jAuthorized,
          variancePct: jVariancePct,
          createdAt: groupInfo?.jobCreatedAt?.toISOString() ?? "",
        };
      }).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

      return {
        trade,
        jobCount: tradeJobIds.length,
        totalBudgeted,
        totalAuthorized,
        avgVariancePct,
        totalChangeOrders: tradeCOs.length,
        totalMissingRequests: tradeMRs.length,
        problemScore,
        coRatePerJob,
        mrRatePerJob,
        changeOrders: tradeCOs.map((co) => ({
          id: co.id,
          jobId: co.jobId,
          jobAddress: co.jobAddress,
          contractorName: co.contractorName,
          trade: co.trade,
          description: co.description,
          amount: parseFloat(co.amountRequested),
          status: co.status,
          pmExplanation: co.pmExplanation,
          createdAt: co.createdAt?.toISOString() ?? "",
        })),
        missingRequests: tradeMRs.map((mr) => ({
          id: mr.id,
          jobId: mr.jobId,
          jobAddress: mr.jobAddress,
          contractorName: mr.contractorName,
          trade: mr.trade,
          description: mr.description,
          quotedAmount: parseFloat(mr.quotedAmount),
          status: mr.status,
          createdAt: mr.createdAt?.toISOString() ?? "",
        })),
        jobBreakdown,
      };
    });

    // Sort by problem score descending
    tradeRows.sort((a, b) => b.problemScore - a.problemScore);

    // SOW weakness summary
    const top3ByCO = [...tradeRows]
      .sort((a, b) => b.coRatePerJob - a.coRatePerJob)
      .slice(0, 3)
      .map((t) => ({ trade: t.trade, value: t.coRatePerJob }));

    const top3ByMR = [...tradeRows]
      .sort((a, b) => b.mrRatePerJob - a.mrRatePerJob)
      .slice(0, 3)
      .map((t) => ({ trade: t.trade, value: t.mrRatePerJob }));

    const top3ByVariance = [...tradeRows]
      .sort((a, b) => b.avgVariancePct - a.avgVariancePct)
      .slice(0, 3)
      .map((t) => ({ trade: t.trade, value: t.avgVariancePct }));

    res.json({
      trades: tradeRows,
      weakness: { top3ByCO, top3ByMR, top3ByVariance },
    });
  }
);

// GET /api/analytics/root-cause — change order root cause breakdown
router.get(
  "/root-cause",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const rows = await db
      .select({
        category: changeOrdersTable.rootCauseCategory,
        count: sql<number>`count(*)::int`,
        totalAmount: sql<string>`coalesce(sum(${changeOrdersTable.amountRequested}::numeric), 0)`,
      })
      .from(changeOrdersTable)
      .where(and(eq(changeOrdersTable.status, "approved"), isNotNull(changeOrdersTable.rootCauseCategory)))
      .groupBy(changeOrdersTable.rootCauseCategory)
      .orderBy(sql`count(*) desc`);

    const total = rows.reduce((s, r) => s + r.count, 0);
    res.json(rows.map(r => ({
      category: r.category,
      count: r.count,
      totalAmount: parseFloat(r.totalAmount),
      pct: total > 0 ? parseFloat(((r.count / total) * 100).toFixed(1)) : 0,
    })));
  }
);

// GET /api/analytics/project-timeline — aggregated per-line-item timeline for all jobs
router.get(
  "/project-timeline",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (_req, res) => {
    // Aggregate all DRLI records per line item.
    // For each child line item, take the earliest start and latest end across
    // all draw requests (verified dates take priority over contractor dates).
    const result = await db.execute(sql`
      SELECT
        li.id                                                                        AS "lineItemId",
        dr.job_id                                                                    AS "jobId",
        j.address                                                                    AS "jobAddress",
        COALESCE(NULLIF(li.name, ''), li.trade)                                      AS "itemName",
        li.description                                                               AS "description",
        COALESCE(parent_li.trade, li.trade)                                          AS "tradeGroup",
        MIN(u.name)                                                                  AS "contractorName",
        MIN(COALESCE(drli.verified_start_date, drli.contractor_start_date))::text    AS "effectiveStart",
        MAX(COALESCE(drli.verified_end_date, drli.contractor_end_date))::text        AS "effectiveEnd",
        BOOL_OR(drli.verified_start_date IS NOT NULL)                                AS "hasVerifiedDates",
        SUM(drli.dollar_amount)::float                                               AS "totalAmount"
      FROM draw_request_line_items drli
      JOIN draw_requests dr         ON dr.id = drli.draw_request_id
      JOIN line_items li            ON li.id = drli.line_item_id
                                    AND li.parent_line_item_id IS NOT NULL
      LEFT JOIN line_items parent_li ON parent_li.id = li.parent_line_item_id
      JOIN jobs j                   ON j.id = dr.job_id
      JOIN users u                  ON u.id = dr.submitted_by_user_id
      WHERE (drli.contractor_start_date IS NOT NULL OR drli.verified_start_date IS NOT NULL)
      GROUP BY
        li.id, dr.job_id, j.address, li.name, li.trade, li.description, parent_li.trade
      ORDER BY
        dr.job_id,
        MIN(COALESCE(drli.verified_start_date, drli.contractor_start_date))
    `);
    res.json(result.rows);
  }
);

// GET /api/analytics/timeline — draw request timeline data
router.get(
  "/timeline",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const rows = await db
      .select({
        drawRequestId: drawRequestLineItemsTable.drawRequestId,
        lineItemId: drawRequestLineItemsTable.lineItemId,
        trade: lineItemsTable.trade,
        jobId: drawRequestsTable.jobId,
        jobAddress: jobsTable.address,
        contractorName: usersTable.name,
        contractorStartDate: drawRequestLineItemsTable.contractorStartDate,
        contractorEndDate: drawRequestLineItemsTable.contractorEndDate,
        verifiedStartDate: drawRequestLineItemsTable.verifiedStartDate,
        verifiedEndDate: drawRequestLineItemsTable.verifiedEndDate,
        datesVerifiedAt: drawRequestLineItemsTable.datesVerifiedAt,
        dollarAmount: drawRequestLineItemsTable.dollarAmount,
        status: drawRequestsTable.status,
        createdAt: drawRequestsTable.createdAt,
      })
      .from(drawRequestLineItemsTable)
      .innerJoin(drawRequestsTable, eq(drawRequestsTable.id, drawRequestLineItemsTable.drawRequestId))
      .innerJoin(lineItemsTable, eq(lineItemsTable.id, drawRequestLineItemsTable.lineItemId))
      .innerJoin(jobsTable, eq(jobsTable.id, drawRequestsTable.jobId))
      .innerJoin(usersTable, eq(usersTable.id, drawRequestsTable.submittedByUserId))
      .where(isNotNull(drawRequestLineItemsTable.contractorStartDate));

    res.json(rows.map(r => ({
      ...r,
      dollarAmount: parseFloat(r.dollarAmount),
    })));
  }
);

// GET /api/analytics/cost-per-sqft — all cost per sqft records
router.get(
  "/cost-per-sqft",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const rows = await db
      .select({
        id: jobCostPerSqftTable.id,
        jobId: jobCostPerSqftTable.jobId,
        jobAddress: jobsTable.address,
        sqft: jobCostPerSqftTable.sqft,
        renovationType: jobCostPerSqftTable.renovationType,
        totalLaborCost: jobCostPerSqftTable.totalLaborCost,
        totalConstructionMaterials: jobCostPerSqftTable.totalConstructionMaterials,
        totalDesignMaterials: jobCostPerSqftTable.totalDesignMaterials,
        trueTotalCost: jobCostPerSqftTable.trueTotalCost,
        laborCostPerSqft: jobCostPerSqftTable.laborCostPerSqft,
        constructionMaterialsPerSqft: jobCostPerSqftTable.constructionMaterialsPerSqft,
        designMaterialsPerSqft: jobCostPerSqftTable.designMaterialsPerSqft,
        trueTotalCostPerSqft: jobCostPerSqftTable.trueTotalCostPerSqft,
        calculatedAt: jobCostPerSqftTable.calculatedAt,
      })
      .from(jobCostPerSqftTable)
      .innerJoin(jobsTable, eq(jobsTable.id, jobCostPerSqftTable.jobId))
      .orderBy(jobCostPerSqftTable.calculatedAt);

    res.json(rows.map(r => ({
      ...r,
      totalLaborCost: parseFloat(r.totalLaborCost || "0"),
      totalConstructionMaterials: parseFloat(r.totalConstructionMaterials || "0"),
      totalDesignMaterials: parseFloat(r.totalDesignMaterials || "0"),
      trueTotalCost: parseFloat(r.trueTotalCost || "0"),
      laborCostPerSqft: parseFloat(r.laborCostPerSqft || "0"),
      constructionMaterialsPerSqft: parseFloat(r.constructionMaterialsPerSqft || "0"),
      designMaterialsPerSqft: parseFloat(r.designMaterialsPerSqft || "0"),
      trueTotalCostPerSqft: parseFloat(r.trueTotalCostPerSqft || "0"),
    })));
  }
);

// GET /api/analytics/timeline-export — CSV export
router.get(
  "/timeline-export",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const rows = await db
      .select({
        jobAddress: jobsTable.address,
        contractorName: usersTable.name,
        trade: lineItemsTable.trade,
        contractorStartDate: drawRequestLineItemsTable.contractorStartDate,
        contractorEndDate: drawRequestLineItemsTable.contractorEndDate,
        verifiedStartDate: drawRequestLineItemsTable.verifiedStartDate,
        verifiedEndDate: drawRequestLineItemsTable.verifiedEndDate,
        dollarAmount: drawRequestLineItemsTable.dollarAmount,
        drawStatus: drawRequestsTable.status,
        submittedAt: drawRequestsTable.createdAt,
      })
      .from(drawRequestLineItemsTable)
      .innerJoin(drawRequestsTable, eq(drawRequestsTable.id, drawRequestLineItemsTable.drawRequestId))
      .innerJoin(lineItemsTable, eq(lineItemsTable.id, drawRequestLineItemsTable.lineItemId))
      .innerJoin(jobsTable, eq(jobsTable.id, drawRequestsTable.jobId))
      .innerJoin(usersTable, eq(usersTable.id, drawRequestsTable.submittedByUserId))
      .where(isNotNull(drawRequestLineItemsTable.contractorStartDate));

    const headers = ["Job Address", "Contractor", "Trade", "Start Date", "End Date", "Verified Start", "Verified End", "Amount", "Draw Status", "Submitted At"];
    const csvRows = rows.map(r => [
      `"${r.jobAddress?.replace(/"/g, '""') ?? ""}"`,
      `"${r.contractorName?.replace(/"/g, '""') ?? ""}"`,
      `"${r.trade?.replace(/"/g, '""') ?? ""}"`,
      r.contractorStartDate ?? "",
      r.contractorEndDate ?? "",
      r.verifiedStartDate ?? "",
      r.verifiedEndDate ?? "",
      r.dollarAmount ?? "",
      r.drawStatus ?? "",
      r.submittedAt instanceof Date ? r.submittedAt.toISOString() : "",
    ].join(","));

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="timeline-export-${Date.now()}.csv"`);
    res.send([headers.join(","), ...csvRows].join("\n"));
  }
);

// GET /api/analytics/cost-per-sqft-export — CSV export
router.get(
  "/cost-per-sqft-export",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const rows = await db
      .select({
        jobAddress: jobsTable.address,
        sqft: jobCostPerSqftTable.sqft,
        renovationType: jobCostPerSqftTable.renovationType,
        laborCostPerSqft: jobCostPerSqftTable.laborCostPerSqft,
        constructionMaterialsPerSqft: jobCostPerSqftTable.constructionMaterialsPerSqft,
        designMaterialsPerSqft: jobCostPerSqftTable.designMaterialsPerSqft,
        trueTotalCostPerSqft: jobCostPerSqftTable.trueTotalCostPerSqft,
        trueTotalCost: jobCostPerSqftTable.trueTotalCost,
        calculatedAt: jobCostPerSqftTable.calculatedAt,
      })
      .from(jobCostPerSqftTable)
      .innerJoin(jobsTable, eq(jobsTable.id, jobCostPerSqftTable.jobId))
      .orderBy(jobCostPerSqftTable.calculatedAt);

    const headers = ["Job Address", "Sqft", "Renovation Type", "Labor $/sqft", "Const. Mat. $/sqft", "Design Mat. $/sqft", "True Total $/sqft", "True Total Cost", "Calculated At"];
    const csvRows = rows.map(r => [
      `"${r.jobAddress?.replace(/"/g, '""') ?? ""}"`,
      r.sqft ?? "",
      `"${(r.renovationType ?? "").replace(/"/g, '""')}"`,
      r.laborCostPerSqft ?? "",
      r.constructionMaterialsPerSqft ?? "",
      r.designMaterialsPerSqft ?? "",
      r.trueTotalCostPerSqft ?? "",
      r.trueTotalCost ?? "",
      r.calculatedAt instanceof Date ? r.calculatedAt.toISOString() : "",
    ].join(","));

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename="cost-per-sqft-export-${Date.now()}.csv"`);
    res.send([headers.join(","), ...csvRows].join("\n"));
  }
);

export default router;
