import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  materialsSpendingTable,
  jobsTable,
  usersTable,
} from "@workspace/db/schema";
import { eq, and, desc } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router({ mergeParams: true });

// GET /api/jobs/:id/materials-spending
router.get(
  "/",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const jobId = parseInt(req.params.id);
    if (isNaN(jobId)) { res.status(400).json({ error: "Invalid job id" }); return; }

    const [job] = await db.select({ id: jobsTable.id }).from(jobsTable).where(eq(jobsTable.id, jobId)).limit(1);
    if (!job) { res.status(404).json({ error: "Job not found" }); return; }

    const entries = await db
      .select({
        id: materialsSpendingTable.id,
        jobId: materialsSpendingTable.jobId,
        amount: materialsSpendingTable.amount,
        note: materialsSpendingTable.note,
        enteredByUserId: materialsSpendingTable.enteredByUserId,
        enteredByName: usersTable.name,
        createdAt: materialsSpendingTable.createdAt,
      })
      .from(materialsSpendingTable)
      .leftJoin(usersTable, eq(usersTable.id, materialsSpendingTable.enteredByUserId))
      .where(eq(materialsSpendingTable.jobId, jobId))
      .orderBy(desc(materialsSpendingTable.createdAt));

    res.json(entries);
  }
);

// POST /api/jobs/:id/materials-spending
router.post(
  "/",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const jobId = parseInt(req.params.id);
    if (isNaN(jobId)) { res.status(400).json({ error: "Invalid job id" }); return; }

    const user = req.user!;
    const { amount, note } = req.body;

    if (amount == null || isNaN(parseFloat(amount))) {
      res.status(400).json({ error: "amount is required and must be a number" });
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (parsedAmount <= 0) {
      res.status(400).json({ error: "amount must be greater than 0" });
      return;
    }

    const [job] = await db.select({ id: jobsTable.id }).from(jobsTable).where(eq(jobsTable.id, jobId)).limit(1);
    if (!job) { res.status(404).json({ error: "Job not found" }); return; }

    const [entry] = await db
      .insert(materialsSpendingTable)
      .values({
        jobId,
        amount: parsedAmount.toString(),
        note: note?.trim() || null,
        enteredByUserId: user.id,
      })
      .returning();

    const [full] = await db
      .select({
        id: materialsSpendingTable.id,
        jobId: materialsSpendingTable.jobId,
        amount: materialsSpendingTable.amount,
        note: materialsSpendingTable.note,
        enteredByUserId: materialsSpendingTable.enteredByUserId,
        enteredByName: usersTable.name,
        createdAt: materialsSpendingTable.createdAt,
      })
      .from(materialsSpendingTable)
      .leftJoin(usersTable, eq(usersTable.id, materialsSpendingTable.enteredByUserId))
      .where(eq(materialsSpendingTable.id, entry.id));

    res.status(201).json(full);
  }
);

// DELETE /api/jobs/:id/materials-spending/:spendingId
router.delete(
  "/:spendingId",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const jobId = parseInt(req.params.id);
    const spendingId = parseInt(req.params.spendingId);
    if (isNaN(jobId) || isNaN(spendingId)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const [entry] = await db
      .select()
      .from(materialsSpendingTable)
      .where(and(eq(materialsSpendingTable.id, spendingId), eq(materialsSpendingTable.jobId, jobId)))
      .limit(1);

    if (!entry) {
      res.status(404).json({ error: "Spending entry not found" });
      return;
    }

    await db.delete(materialsSpendingTable).where(eq(materialsSpendingTable.id, spendingId));
    res.status(204).end();
  }
);

export default router;
