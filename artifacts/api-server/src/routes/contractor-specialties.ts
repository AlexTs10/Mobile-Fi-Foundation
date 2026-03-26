import { Router, type IRouter } from "express";
import jwt from "jsonwebtoken";
import { db } from "@workspace/db";
import { contractorSpecialtiesTable } from "@workspace/db/schema";
import { eq, asc } from "drizzle-orm";
import { JWT_SECRET, authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

const DEFAULT_SPECIALTIES = [
  "Crew Lead",
  "Electrician",
  "Plumber",
  "HVAC",
  "Painting",
  "Flooring",
  "Tile Installer",
  "Countertop Installer",
  "Cabinet Installer",
];

async function ensureDefaultSpecialties() {
  const existing = await db
    .select({ id: contractorSpecialtiesTable.id })
    .from(contractorSpecialtiesTable)
    .limit(1);
  if (existing.length === 0) {
    await db.insert(contractorSpecialtiesTable).values(
      DEFAULT_SPECIALTIES.map((name) => ({ name, active: true }))
    );
  }
}

// GET /api/contractor-specialties — public for active specialties (needed for registration form before auth)
// ?all=true is restricted to authenticated pm/owner/ops
router.get("/", async (req, res) => {
  await ensureDefaultSpecialties();

  const wantsAll = req.query.all === "true";

  if (wantsAll) {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!token) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    try {
      const payload = jwt.verify(token, JWT_SECRET) as { role?: string };
      const allowedRoles = ["pm", "owner", "ops"];
      if (!payload.role || !allowedRoles.includes(payload.role)) {
        res.status(403).json({ error: "Insufficient permissions" });
        return;
      }
    } catch {
      res.status(401).json({ error: "Invalid token" });
      return;
    }
  }

  const rows = await db
    .select()
    .from(contractorSpecialtiesTable)
    .where(wantsAll ? undefined : eq(contractorSpecialtiesTable.active, true))
    .orderBy(asc(contractorSpecialtiesTable.name));
  res.json(rows);
});

// POST /api/contractor-specialties — add specialty (pm/owner/ops only)
router.post(
  "/",
  authenticateToken,
  requireRole("pm", "owner", "ops"),
  async (req, res) => {
    const { name } = req.body as { name?: string };
    if (!name || name.trim().length < 2) {
      res.status(400).json({ error: "Specialty name must be at least 2 characters" });
      return;
    }
    const trimmed = name.trim();
    const [existing] = await db
      .select({ id: contractorSpecialtiesTable.id })
      .from(contractorSpecialtiesTable)
      .where(eq(contractorSpecialtiesTable.name, trimmed))
      .limit(1);
    if (existing) {
      res.status(409).json({ error: "A specialty with that name already exists" });
      return;
    }
    const [specialty] = await db
      .insert(contractorSpecialtiesTable)
      .values({ name: trimmed, active: true })
      .returning();
    res.status(201).json(specialty);
  }
);

// PATCH /api/contractor-specialties/:id — toggle active state (pm/owner/ops only)
router.patch(
  "/:id",
  authenticateToken,
  requireRole("pm", "owner", "ops"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    const { active } = req.body as { active?: boolean };
    if (typeof active !== "boolean") {
      res.status(400).json({ error: "active (boolean) is required" });
      return;
    }
    const [specialty] = await db
      .select()
      .from(contractorSpecialtiesTable)
      .where(eq(contractorSpecialtiesTable.id, id))
      .limit(1);
    if (!specialty) {
      res.status(404).json({ error: "Specialty not found" });
      return;
    }
    const [updated] = await db
      .update(contractorSpecialtiesTable)
      .set({ active })
      .where(eq(contractorSpecialtiesTable.id, id))
      .returning();
    res.json(updated);
  }
);

export default router;
