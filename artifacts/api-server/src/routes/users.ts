import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

const INTERNAL_ROLES = ["pm", "ops", "owner"] as const;

function deriveUsername(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "_");
}

// GET /api/users — all users, owner only, never returns password_hash
router.get(
  "/",
  authenticateToken,
  requireRole("owner"),
  async (_req, res) => {
    const users = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        companyName: usersTable.companyName,
        email: usersTable.email,
        phone: usersTable.phone,
        role: usersTable.role,
        tradeSpecialty: usersTable.tradeSpecialty,
        createdAt: usersTable.createdAt,
      })
      .from(usersTable)
      .orderBy(usersTable.createdAt);

    res.json(users);
  }
);

// POST /api/users — create internal user (pm | ops | owner), owner only
router.post(
  "/",
  authenticateToken,
  requireRole("owner"),
  async (req, res) => {
    const { name, companyName, email, phone, password, role } = req.body;

    if (!name || !email || !password || !role) {
      res.status(400).json({ error: "name, email, password, and role are required" });
      return;
    }

    if (!INTERNAL_ROLES.includes(role)) {
      res.status(400).json({ error: `role must be one of: ${INTERNAL_ROLES.join(", ")}` });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check email uniqueness
    const [existingEmail] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.email, normalizedEmail))
      .limit(1);

    if (existingEmail) {
      res.status(409).json({ error: "An account with this email already exists" });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const derivedUsername = deriveUsername(normalizedEmail);
    let finalUsername = derivedUsername;
    const [existingUsername] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.username, derivedUsername))
      .limit(1);
    if (existingUsername) {
      finalUsername = `${derivedUsername}_${Date.now()}`;
    }

    const [user] = await db
      .insert(usersTable)
      .values({
        name,
        companyName: companyName || null,
        email: normalizedEmail,
        phone: phone || null,
        username: finalUsername,
        passwordHash,
        role,
        firstPaymentPending: false,
      })
      .returning({
        id: usersTable.id,
        name: usersTable.name,
        companyName: usersTable.companyName,
        email: usersTable.email,
        phone: usersTable.phone,
        role: usersTable.role,
        createdAt: usersTable.createdAt,
      });

    res.status(201).json(user);
  }
);

// PATCH /api/users/me — update current user's language preference (any authenticated user)
router.patch(
  "/me",
  authenticateToken,
  async (req, res) => {
    const currentUserId = (req as { user?: { id: number } }).user?.id;
    if (!currentUserId) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    const { languagePreference } = req.body;
    if (!languagePreference || !["en", "es"].includes(languagePreference)) {
      res.status(400).json({ error: "languagePreference must be 'en' or 'es'" });
      return;
    }

    const [updated] = await db
      .update(usersTable)
      .set({ languagePreference })
      .where(eq(usersTable.id, currentUserId))
      .returning({ id: usersTable.id, languagePreference: usersTable.languagePreference });

    res.json(updated);
  }
);

// DELETE /api/users/:id — remove a user, owner only, cannot delete yourself
router.delete(
  "/:id",
  authenticateToken,
  requireRole("owner"),
  async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid user id" });
      return;
    }

    const currentUserId = (req as { user?: { id: number } }).user?.id;
    if (currentUserId === id) {
      res.status(400).json({ error: "You cannot delete your own account" });
      return;
    }

    const [deleted] = await db
      .delete(usersTable)
      .where(eq(usersTable.id, id))
      .returning({ id: usersTable.id });

    if (!deleted) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    res.json({ success: true });
  }
);

export default router;
