import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { tradesTable } from "@workspace/db/schema";
import { eq, asc } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

const DEFAULT_TRADES = [
  "Demo", "Framing", "Electrical", "Plumbing", "HVAC", "Tile",
  "Flooring", "Cabinets", "Drywall", "Paint", "Roofing", "Siding",
  "Foundation", "Windows", "Doors", "Landscaping", "Cleaning", "Other",
];

async function ensureDefaultTrades() {
  const existing = await db.select({ id: tradesTable.id }).from(tradesTable).limit(1);
  if (existing.length === 0) {
    await db.insert(tradesTable).values(
      DEFAULT_TRADES.map((name) => ({ name, active: true }))
    );
  }
}

// GET /api/trades — list trades (active only by default, ?all=true for PM+)
router.get("/", authenticateToken, async (req, res) => {
  await ensureDefaultTrades();
  const user = req.user!;
  const showAll = req.query.all === "true" && (user.role === "pm" || user.role === "ops" || user.role === "owner");
  const rows = await db
    .select()
    .from(tradesTable)
    .where(showAll ? undefined : eq(tradesTable.active, true))
    .orderBy(asc(tradesTable.name));
  res.json(rows);
});

// POST /api/trades — create trade (PM/owner only)
router.post("/", authenticateToken, requireRole("pm", "owner"), async (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name || name.trim().length < 2) {
    res.status(400).json({ error: "Trade name must be at least 2 characters" });
    return;
  }
  const trimmed = name.trim();
  const [existing] = await db
    .select({ id: tradesTable.id })
    .from(tradesTable)
    .where(eq(tradesTable.name, trimmed))
    .limit(1);
  if (existing) {
    res.status(409).json({ error: "A trade with that name already exists" });
    return;
  }
  const [trade] = await db
    .insert(tradesTable)
    .values({ name: trimmed, active: true, createdByUserId: req.user!.id })
    .returning();
  res.status(201).json(trade);
});

// PATCH /api/trades/:id — toggle active state (PM/owner only)
router.patch("/:id", authenticateToken, requireRole("pm", "owner"), async (req, res) => {
  const id = parseInt(req.params.id);
  const { active } = req.body as { active?: boolean };
  if (typeof active !== "boolean") {
    res.status(400).json({ error: "active (boolean) is required" });
    return;
  }
  const [trade] = await db
    .select()
    .from(tradesTable)
    .where(eq(tradesTable.id, id))
    .limit(1);
  if (!trade) {
    res.status(404).json({ error: "Trade not found" });
    return;
  }
  const [updated] = await db
    .update(tradesTable)
    .set({ active })
    .where(eq(tradesTable.id, id))
    .returning();
  res.json(updated);
});

export default router;
