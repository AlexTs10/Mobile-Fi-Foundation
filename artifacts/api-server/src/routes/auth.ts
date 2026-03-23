import { Router, type IRouter } from "express";
import multer from "multer";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { db } from "@workspace/db";
import {
  usersTable,
  invitesTable,
  jobAssignmentsTable,
  lineItemsTable,
} from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import { JWT_SECRET, authenticateToken } from "../middlewares/auth.js";

const router: IRouter = Router();
const upload = multer({ storage: multer.memoryStorage() });

router.post("/login", async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    res.status(400).json({ error: "Username and password are required" });
    return;
  }

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.username, username))
    .limit(1);

  if (!user) {
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid username or password" });
    return;
  }

  const token = jwt.sign(
    { id: user.id, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: "7d" }
  );

  res.json({
    token,
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role,
      companyName: user.companyName,
      firstPaymentPending: user.firstPaymentPending,
    },
  });
});

router.get("/me", authenticateToken, async (req, res) => {
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.id, req.user!.id))
    .limit(1);

  if (!user) {
    res.status(404).json({ error: "User not found" });
    return;
  }

  res.json({
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
    companyName: user.companyName,
    firstPaymentPending: user.firstPaymentPending,
  });
});

// POST /api/auth/register/:token — contractor registration via invite
router.post("/register/:token", upload.single("w9"), async (req, res) => {
  const { token } = req.params;
  const { name, companyName, email, phone, username, password, achRouting, achAccount, achAccountType } =
    req.body;

  if (!name || !username || !password) {
    res.status(400).json({ error: "name, username, and password are required" });
    return;
  }

  // Validate invite token
  const [invite] = await db
    .select()
    .from(invitesTable)
    .where(eq(invitesTable.token, token))
    .limit(1);

  if (!invite || invite.used) {
    res.status(404).json({ error: "Invite not found or already used" });
    return;
  }

  // Check username uniqueness
  const [existing] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.username, username))
    .limit(1);

  if (existing) {
    res.status(400).json({ error: "Username already taken" });
    return;
  }

  // TODO: uploadToGoogleDrive(req.file, jobFolder) — stub, log to console
  if (req.file) {
    console.log(`TODO: Upload W9 file "${req.file.originalname}" to Google Drive for job ${invite.jobId}`);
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
      role: "contractor",
      firstPaymentPending: true,
      achRouting: achRouting || null,
      achAccount: achAccount || null,
      achAccountType: achAccountType || null,
    })
    .returning();

  // Assign user to the job from the invite
  if (invite.jobId) {
    const existingAssignment = await db
      .select()
      .from(jobAssignmentsTable)
      .where(
        and(
          eq(jobAssignmentsTable.jobId, invite.jobId),
          eq(jobAssignmentsTable.userId, user.id)
        )
      );

    if (existingAssignment.length === 0) {
      await db.insert(jobAssignmentsTable).values({
        jobId: invite.jobId,
        userId: user.id,
      });
    }

    // If invite has a line_item_id: assign user to that line item, clear placeholder
    if (invite.lineItemId) {
      await db
        .update(lineItemsTable)
        .set({ assignedToUserId: user.id, placeholderName: null })
        .where(eq(lineItemsTable.id, invite.lineItemId));
    }
  }

  // Mark invite as used
  await db
    .update(invitesTable)
    .set({ used: true })
    .where(eq(invitesTable.id, invite.id));

  // Issue JWT
  const jwtToken = jwt.sign(
    { id: user.id, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: "7d" }
  );

  res.json({
    token: jwtToken,
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role,
      companyName: user.companyName,
      firstPaymentPending: user.firstPaymentPending,
    },
  });
});

export default router;
