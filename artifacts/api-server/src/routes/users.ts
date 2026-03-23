import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

const INTERNAL_ROLES = ["pm", "ops", "owner"] as const;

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
        username: usersTable.username,
        role: usersTable.role,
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
    const { name, companyName, email, phone, username, password, role } = req.body;

    if (!name || !username || !password || !role) {
      res.status(400).json({ error: "name, username, password, and role are required" });
      return;
    }

    if (!INTERNAL_ROLES.includes(role)) {
      res.status(400).json({ error: `role must be one of: ${INTERNAL_ROLES.join(", ")}` });
      return;
    }

    // Check username uniqueness
    const [existing] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.username, username))
      .limit(1);

    if (existing) {
      res.status(409).json({ error: "Username already taken" });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const [user] = await db
      .insert(usersTable)
      .values({
        name,
        companyName: companyName || null,
        email: email || null,
        phone: phone || null,
        username,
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
        username: usersTable.username,
        role: usersTable.role,
        createdAt: usersTable.createdAt,
      });

    res.status(201).json(user);
  }
);

export default router;
