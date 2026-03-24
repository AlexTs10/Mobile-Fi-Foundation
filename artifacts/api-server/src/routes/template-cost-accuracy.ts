import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  templateCostAccuracyLogTable,
  sowTemplatesTable,
  sowTemplateLineItemsTable,
  lineItemsTable,
  jobsTable,
} from "@workspace/db/schema";
import { eq, and, inArray, or } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

// ── Calculate cost accuracy for a job ────────────────────────────────────────
router.post(
  "/calculate",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const { job_id } = req.body as { job_id?: number };
    if (!job_id || isNaN(job_id)) {
      res.status(400).json({ error: "job_id is required" });
      return;
    }
    const count = await runCostAccuracyForJob(job_id);
    res.json({ created: count });
  }
);

// ── Exported helper so jobs.ts can call on status → complete ─────────────────
export async function runCostAccuracyForJob(jobId: number): Promise<number> {
  const job = await db
    .select({ id: jobsTable.id })
    .from(jobsTable)
    .where(eq(jobsTable.id, jobId))
    .limit(1);
  if (job.length === 0) return 0;

  const leafItems = await db
    .select()
    .from(lineItemsTable)
    .where(
      and(
        eq(lineItemsTable.jobId, jobId),
        eq(lineItemsTable.wasMissingFromSow, false)
      )
    );

  if (leafItems.length === 0) return 0;

  const allTemplateItems = await db
    .select()
    .from(sowTemplateLineItemsTable)
    .where(eq(sowTemplateLineItemsTable.isParent, false));

  let created = 0;

  for (const li of leafItems) {
    if (!li.pricePerUnit || parseFloat(li.pricePerUnit) === 0) continue;

    const exactMatch = allTemplateItems.find(
      (t) =>
        t.trade.trim().toLowerCase() === li.trade.trim().toLowerCase() &&
        t.description.trim().toLowerCase() === li.description.trim().toLowerCase()
    );
    const tradeMatch = !exactMatch
      ? allTemplateItems.find(
          (t) => t.trade.trim().toLowerCase() === li.trade.trim().toLowerCase()
        )
      : null;

    const match = exactMatch ?? tradeMatch;
    if (!match || !match.pricePerUnit) continue;

    const templateUnitCost = parseFloat(match.pricePerUnit);
    const actualUnitCost = parseFloat(li.pricePerUnit);
    if (templateUnitCost === 0) continue;

    const varianceAmount = actualUnitCost - templateUnitCost;
    const variancePercent = ((varianceAmount / templateUnitCost) * 100);
    const flagged = Math.abs(variancePercent) > 15;

    const existing = await db
      .select({ id: templateCostAccuracyLogTable.id })
      .from(templateCostAccuracyLogTable)
      .where(
        and(
          eq(templateCostAccuracyLogTable.jobId, jobId),
          eq(templateCostAccuracyLogTable.lineItemId, li.id),
          eq(templateCostAccuracyLogTable.templateLineItemId, match.id)
        )
      )
      .limit(1);

    if (existing.length > 0) continue;

    await db.insert(templateCostAccuracyLogTable).values({
      templateId: match.templateId,
      templateLineItemId: match.id,
      jobId,
      lineItemId: li.id,
      templateUnitCost: String(templateUnitCost),
      actualUnitCost: String(actualUnitCost),
      varianceAmount: String(varianceAmount.toFixed(4)),
      variancePercent: String(variancePercent.toFixed(2)),
      flagged,
    });
    created++;
  }

  return created;
}

// ── List cost accuracy logs ───────────────────────────────────────────────────
router.get(
  "/",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const filter = (req.query.filter as string) ?? "flagged";
    const templateId = req.query.template_id ? parseInt(req.query.template_id as string) : null;
    const trade = req.query.trade as string | undefined;

    const logs = await db
      .select({
        id: templateCostAccuracyLogTable.id,
        templateId: templateCostAccuracyLogTable.templateId,
        templateLineItemId: templateCostAccuracyLogTable.templateLineItemId,
        jobId: templateCostAccuracyLogTable.jobId,
        lineItemId: templateCostAccuracyLogTable.lineItemId,
        templateUnitCost: templateCostAccuracyLogTable.templateUnitCost,
        actualUnitCost: templateCostAccuracyLogTable.actualUnitCost,
        varianceAmount: templateCostAccuracyLogTable.varianceAmount,
        variancePercent: templateCostAccuracyLogTable.variancePercent,
        flagged: templateCostAccuracyLogTable.flagged,
        reviewed: templateCostAccuracyLogTable.reviewed,
        createdAt: templateCostAccuracyLogTable.createdAt,
        templateName: sowTemplatesTable.name,
        templateItemTrade: sowTemplateLineItemsTable.trade,
        templateItemDescription: sowTemplateLineItemsTable.description,
        jobAddress: jobsTable.address,
        jobStatus: jobsTable.status,
      })
      .from(templateCostAccuracyLogTable)
      .leftJoin(sowTemplatesTable, eq(sowTemplatesTable.id, templateCostAccuracyLogTable.templateId))
      .leftJoin(sowTemplateLineItemsTable, eq(sowTemplateLineItemsTable.id, templateCostAccuracyLogTable.templateLineItemId))
      .leftJoin(jobsTable, eq(jobsTable.id, templateCostAccuracyLogTable.jobId))
      .orderBy(templateCostAccuracyLogTable.variancePercent);

    let filtered = logs;
    if (filter === "flagged") filtered = filtered.filter((l) => l.flagged && !l.reviewed);
    else if (filter === "unreviewed") filtered = filtered.filter((l) => !l.reviewed);
    else if (filter === "reviewed") filtered = filtered.filter((l) => l.reviewed);

    if (templateId) filtered = filtered.filter((l) => l.templateId === templateId);
    if (trade) filtered = filtered.filter((l) => l.templateItemTrade?.toLowerCase().includes(trade.toLowerCase()));

    res.json(filtered);
  }
);

// ── Mark reviewed ─────────────────────────────────────────────────────────────
router.patch(
  "/:id/reviewed",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    const { update_template } = req.body as { update_template?: boolean };

    const [log] = await db
      .select()
      .from(templateCostAccuracyLogTable)
      .where(eq(templateCostAccuracyLogTable.id, id))
      .limit(1);

    if (!log) { res.status(404).json({ error: "Log entry not found" }); return; }

    await db
      .update(templateCostAccuracyLogTable)
      .set({ reviewed: true })
      .where(eq(templateCostAccuracyLogTable.id, id));

    if (update_template) {
      await db
        .update(sowTemplateLineItemsTable)
        .set({ pricePerUnit: log.actualUnitCost })
        .where(eq(sowTemplateLineItemsTable.id, log.templateLineItemId));

      await db
        .update(sowTemplatesTable)
        .set({ updatedAt: new Date() })
        .where(eq(sowTemplatesTable.id, log.templateId));
    }

    res.json({ success: true, updatedTemplate: !!update_template, newPrice: log.actualUnitCost });
  }
);

// ── Summary per template ──────────────────────────────────────────────────────
router.get(
  "/summary",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (_req, res) => {
    const templates = await db.select().from(sowTemplatesTable);
    const allLogs = await db
      .select({
        id: templateCostAccuracyLogTable.id,
        templateId: templateCostAccuracyLogTable.templateId,
        templateItemTrade: sowTemplateLineItemsTable.trade,
        variancePercent: templateCostAccuracyLogTable.variancePercent,
        flagged: templateCostAccuracyLogTable.flagged,
        reviewed: templateCostAccuracyLogTable.reviewed,
      })
      .from(templateCostAccuracyLogTable)
      .leftJoin(sowTemplateLineItemsTable, eq(sowTemplateLineItemsTable.id, templateCostAccuracyLogTable.templateLineItemId));

    const summary = templates.map((t) => {
      const tLogs = allLogs.filter((l) => l.templateId === t.id);
      const flaggedLogs = tLogs.filter((l) => l.flagged);
      const avgVariance =
        flaggedLogs.length > 0
          ? flaggedLogs.reduce((s, l) => s + parseFloat(l.variancePercent ?? "0"), 0) / flaggedLogs.length
          : 0;

      const byTrade: Record<string, { count: number; totalVariance: number }> = {};
      for (const l of flaggedLogs) {
        const key = l.templateItemTrade ?? "Unknown";
        if (!byTrade[key]) byTrade[key] = { count: 0, totalVariance: 0 };
        byTrade[key].count++;
        byTrade[key].totalVariance += parseFloat(l.variancePercent ?? "0");
      }

      const tradeNotes = Object.entries(byTrade)
        .filter(([, v]) => Math.abs(v.totalVariance / v.count) > 15)
        .map(([trade, v]) => {
          const avg = v.totalVariance / v.count;
          const dir = avg > 0 ? "above" : "below";
          return `${trade} unit costs are averaging ${Math.abs(avg).toFixed(1)}% ${dir} actual — consider updating`;
        });

      return {
        templateId: t.id,
        templateName: t.name,
        totalFlagged: flaggedLogs.length,
        totalUnreviewed: flaggedLogs.filter((l) => !l.reviewed).length,
        avgVariancePercent: parseFloat(avgVariance.toFixed(2)),
        tradeNotes,
      };
    });

    res.json(summary);
  }
);

export default router;
