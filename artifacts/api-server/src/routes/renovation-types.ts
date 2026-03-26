import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { renovationTypesTable } from "@workspace/db/schema";
import { eq, asc } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

const DEFAULT_RENOVATION_TYPES = [
  "Full Gut Renovation",
  "Kitchen & Bath",
  "Addition",
  "Interior Refresh",
  "Exterior Only",
  "Structural Repair",
  "Mixed / Other",
];

async function ensureDefaultRenovationTypes() {
  const existing = await db.select({ id: renovationTypesTable.id }).from(renovationTypesTable).limit(1);
  if (existing.length === 0) {
    await db.insert(renovationTypesTable).values(
      DEFAULT_RENOVATION_TYPES.map((name) => ({ name, active: true }))
    );
  }
}

// GET /api/renovation-types — list renovation types (active only by default, ?all=true for PM+)
router.get("/", authenticateToken, async (req, res) => {
  await ensureDefaultRenovationTypes();
  const user = req.user!;
  const showAll = req.query.all === "true" && (user.role === "pm" || user.role === "ops" || user.role === "owner");
  const rows = await db
    .select()
    .from(renovationTypesTable)
    .where(showAll ? undefined : eq(renovationTypesTable.active, true))
    .orderBy(asc(renovationTypesTable.name));
  res.json(rows);
});

// POST /api/renovation-types — create renovation type (PM/owner only)
router.post("/", authenticateToken, requireRole("pm", "owner"), async (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name || name.trim().length < 2) {
    res.status(400).json({ error: "Renovation type name must be at least 2 characters" });
    return;
  }
  const trimmed = name.trim();
  const [existing] = await db
    .select({ id: renovationTypesTable.id })
    .from(renovationTypesTable)
    .where(eq(renovationTypesTable.name, trimmed))
    .limit(1);
  if (existing) {
    res.status(409).json({ error: "A renovation type with that name already exists" });
    return;
  }
  const [renovationType] = await db
    .insert(renovationTypesTable)
    .values({ name: trimmed, active: true, createdByUserId: req.user!.id })
    .returning();
  res.status(201).json(renovationType);
});

// PATCH /api/renovation-types/:id — toggle active state (PM/owner only)
router.patch("/:id", authenticateToken, requireRole("pm", "owner"), async (req, res) => {
  const id = parseInt(req.params.id);
  const { active } = req.body as { active?: boolean };
  if (typeof active !== "boolean") {
    res.status(400).json({ error: "active (boolean) is required" });
    return;
  }
  const [renovationType] = await db
    .select()
    .from(renovationTypesTable)
    .where(eq(renovationTypesTable.id, id))
    .limit(1);
  if (!renovationType) {
    res.status(404).json({ error: "Renovation type not found" });
    return;
  }
  const [updated] = await db
    .update(renovationTypesTable)
    .set({ active })
    .where(eq(renovationTypesTable.id, id))
    .returning();
  res.json(updated);
});

export default router;
