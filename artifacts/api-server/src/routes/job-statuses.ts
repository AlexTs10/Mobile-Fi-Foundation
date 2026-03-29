import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { jobStatusesTable } from "@workspace/db/schema";
import { eq, asc } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

const DEFAULT_JOB_STATUSES = [
  { name: "active",           label: "Active",            sortOrder: 1 },
  { name: "under_contract",   label: "Under Contract",    sortOrder: 2 },
  { name: "under_renovation", label: "Under Renovation",  sortOrder: 3 },
  { name: "listed",           label: "Listed",            sortOrder: 4 },
  { name: "complete",         label: "Complete",          sortOrder: 5 },
  { name: "closed",           label: "Closed",            sortOrder: 6 },
  { name: "archived",         label: "Archived",          sortOrder: 7 },
];

async function ensureDefaultStatuses() {
  const existing = await db.select({ id: jobStatusesTable.id }).from(jobStatusesTable).limit(1);
  if (existing.length === 0) {
    await db.insert(jobStatusesTable).values(
      DEFAULT_JOB_STATUSES.map((s) => ({ ...s, active: true }))
    );
  }
}

// GET /api/job-statuses — list all statuses (active only by default, ?all=true for PM+)
router.get("/", authenticateToken, async (req, res) => {
  await ensureDefaultStatuses();
  const user = req.user!;
  const showAll = req.query.all === "true" && (user.role === "pm" || user.role === "ops" || user.role === "owner");
  const rows = await db
    .select()
    .from(jobStatusesTable)
    .where(showAll ? undefined : eq(jobStatusesTable.active, true))
    .orderBy(asc(jobStatusesTable.sortOrder));
  res.json(rows);
});

// PATCH /api/job-statuses/:id — toggle active state (PM/owner only)
router.patch("/:id", authenticateToken, requireRole("pm", "owner"), async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

  const { active } = req.body as { active?: boolean };
  if (typeof active !== "boolean") {
    res.status(400).json({ error: "active (boolean) is required" });
    return;
  }

  const [status] = await db
    .select()
    .from(jobStatusesTable)
    .where(eq(jobStatusesTable.id, id))
    .limit(1);

  if (!status) {
    res.status(404).json({ error: "Job status not found" });
    return;
  }

  const [updated] = await db
    .update(jobStatusesTable)
    .set({ active })
    .where(eq(jobStatusesTable.id, id))
    .returning();

  res.json(updated);
});

export default router;
