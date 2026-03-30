import { Router, type IRouter } from "express";
import { createCipheriv, randomBytes, createHash } from "crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { db } from "@workspace/db";
import {
  usersTable,
  invitesTable,
  jobAssignmentsTable,
  lineItemsTable,
  contractorSpecialtiesTable,
} from "@workspace/db/schema";
import { eq, or, and } from "drizzle-orm";
import { JWT_SECRET, authenticateToken } from "../middlewares/auth.js";
import { ensureDefaultSpecialties } from "../utils/ensure-specialty-defaults.js";

const router: IRouter = Router();

function encryptTaxId(plaintext: string): string {
  const key = createHash("sha256").update(JWT_SECRET).digest();
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-256-cbc", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return `${iv.toString("hex")}:${encrypted.toString("hex")}`;
}

function deriveUsername(email: string): string {
  return email.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "_");
}

router.post("/login", async (req, res) => {
  const { email, username, password } = req.body;
  const identifier = (email || username || "").trim();

  if (!identifier || !password) {
    res.status(400).json({ error: "Email and password are required" });
    return;
  }

  const isEmail = identifier.includes("@");

  let user;
  if (isEmail) {
    [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.email, identifier.toLowerCase()))
      .limit(1);
  } else {
    [user] = await db
      .select()
      .from(usersTable)
      .where(eq(usersTable.username, identifier))
      .limit(1);
  }

  if (!user) {
    res.status(401).json({ error: "Invalid email or password" });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid email or password" });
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
    email: user.email,
    role: user.role,
    companyName: user.companyName,
    firstPaymentPending: user.firstPaymentPending,
  });
});

// POST /api/auth/register/portal — public, no invite token, self-service contractor registration
// MUST be defined before /register/:token so Express does not treat "portal" as a token value
router.post("/register/portal", async (req, res) => {
  const {
    name, companyName, email, phone, password,
    tradeSpecialty,
    achNameOnAccount, achRouting, achAccount, achAccountType,
    legalName, taxIdType, taxId,
    w9AddressLine1, w9AddressLine2, w9City, w9State, w9Zip,
    languagePreference,
  } = req.body as Record<string, string>;

  if (!name || !password || !email || !phone) {
    res.status(400).json({ error: "name, email, phone, and password are required" });
    return;
  }

  if (!tradeSpecialty || !tradeSpecialty.trim()) {
    res.status(400).json({ error: "Trade specialty is required" });
    return;
  }

  await ensureDefaultSpecialties();

  const trimmedSpecialty = tradeSpecialty.trim();
  const [validSpecialty] = await db
    .select({ id: contractorSpecialtiesTable.id })
    .from(contractorSpecialtiesTable)
    .where(and(eq(contractorSpecialtiesTable.name, trimmedSpecialty), eq(contractorSpecialtiesTable.active, true)))
    .limit(1);
  if (!validSpecialty) {
    res.status(400).json({ error: "Invalid or unavailable trade specialty" });
    return;
  }

  if (!legalName || !taxIdType || !taxId || !w9AddressLine1 || !w9City || !w9State || !w9Zip) {
    res.status(400).json({ error: "W9 information is required" });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();

  const [existingEmail] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, normalizedEmail))
    .limit(1);

  if (existingEmail) {
    res.status(400).json({ error: "An account with this email already exists" });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const encryptedTaxId = encryptTaxId(taxId.trim());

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
      name: name.trim(),
      companyName: companyName?.trim() || null,
      email: normalizedEmail,
      phone: phone.trim(),
      username: finalUsername,
      passwordHash,
      role: "contractor",
      firstPaymentPending: true,
      tradeSpecialty: trimmedSpecialty,
      languagePreference: (languagePreference === "es" ? "es" : "en"),
      achNameOnAccount: achNameOnAccount?.trim() || null,
      achRouting: achRouting?.trim() || null,
      achAccount: achAccount?.trim() || null,
      achAccountType: achAccountType?.trim() || null,
      legalName: legalName.trim(),
      taxIdType: taxIdType.trim(),
      taxId: encryptedTaxId,
      w9AddressLine1: w9AddressLine1.trim(),
      w9AddressLine2: w9AddressLine2?.trim() || null,
      w9City: w9City.trim(),
      w9State: w9State.trim(),
      w9Zip: w9Zip.trim(),
    })
    .returning();

  const jwtToken = jwt.sign(
    { id: user.id, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: "7d" }
  );

  res.status(201).json({
    token: jwtToken,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      companyName: user.companyName,
      firstPaymentPending: user.firstPaymentPending,
    },
  });
});

// POST /api/auth/register/:token — contractor registration via invite
router.post("/register/:token", async (req, res) => {
  const { token } = req.params;
  const {
    name, companyName, email, phone, password,
    tradeSpecialty,
    achNameOnAccount, achRouting, achAccount, achAccountType,
    legalName, taxIdType, taxId,
    w9AddressLine1, w9AddressLine2, w9City, w9State, w9Zip,
    languagePreference,
  } = req.body as Record<string, string>;

  if (!name || !email || !password) {
    res.status(400).json({ error: "name, email, and password are required" });
    return;
  }

  if (!tradeSpecialty || !tradeSpecialty.trim()) {
    res.status(400).json({ error: "Trade specialty is required" });
    return;
  }

  await ensureDefaultSpecialties();

  const trimmedSpecialty = tradeSpecialty.trim();
  const [validSpecialty] = await db
    .select({ id: contractorSpecialtiesTable.id })
    .from(contractorSpecialtiesTable)
    .where(and(eq(contractorSpecialtiesTable.name, trimmedSpecialty), eq(contractorSpecialtiesTable.active, true)))
    .limit(1);
  if (!validSpecialty) {
    res.status(400).json({ error: "Invalid or unavailable trade specialty" });
    return;
  }

  if (!legalName || !taxIdType || !taxId || !w9AddressLine1 || !w9City || !w9State || !w9Zip) {
    res.status(400).json({ error: "W9 information is required" });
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

  const normalizedEmail = email.trim().toLowerCase();

  // Check email uniqueness
  const [existingEmail] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, normalizedEmail))
    .limit(1);

  if (existingEmail) {
    res.status(400).json({ error: "An account with this email already exists" });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const encryptedTaxId = encryptTaxId(taxId.trim());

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
      role: "contractor",
      firstPaymentPending: true,
      tradeSpecialty: trimmedSpecialty,
      languagePreference: (languagePreference === "es" ? "es" : "en"),
      achNameOnAccount: achNameOnAccount?.trim() || null,
      achRouting: achRouting || null,
      achAccount: achAccount || null,
      achAccountType: achAccountType || null,
      legalName: legalName.trim(),
      taxIdType: taxIdType.trim(),
      taxId: encryptedTaxId,
      w9AddressLine1: w9AddressLine1.trim(),
      w9AddressLine2: w9AddressLine2?.trim() || null,
      w9City: w9City.trim(),
      w9State: w9State.trim(),
      w9Zip: w9Zip.trim(),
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
      email: user.email,
      role: user.role,
      companyName: user.companyName,
      firstPaymentPending: user.firstPaymentPending,
    },
  });
});

// POST /api/auth/forgot-password — generate a password reset token
router.post("/forgot-password", async (req, res) => {
  const { email } = req.body as { email?: string };
  if (!email || typeof email !== "string") {
    res.status(400).json({ error: "Email is required" });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();

  const [user] = await db
    .select({ id: usersTable.id, email: usersTable.email })
    .from(usersTable)
    .where(eq(usersTable.email, normalizedEmail))
    .limit(1);

  if (!user) {
    res.json({ message: "If an account with that email exists, a reset link has been generated." });
    return;
  }

  const token = randomBytes(32).toString("hex");
  const expiry = new Date(Date.now() + 60 * 60 * 1000);

  await db
    .update(usersTable)
    .set({ passwordResetToken: token, passwordResetExpiry: expiry })
    .where(eq(usersTable.id, user.id));

  const appUrl = process.env.REPLIT_DEV_DOMAIN
    ? `https://${process.env.REPLIT_DEV_DOMAIN}/reset-password/${token}`
    : `http://localhost:3000/reset-password/${token}`;

  console.log(`[PASSWORD RESET] Reset link for ${user.email}: ${appUrl}`);

  res.json({
    message: "Reset link generated.",
    resetUrl: appUrl,
  });
});

// POST /api/auth/reset-password — consume token and set new password
router.post("/reset-password", async (req, res) => {
  const { token, password } = req.body as { token?: string; password?: string };
  if (!token || !password) {
    res.status(400).json({ error: "Token and new password are required" });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: "Password must be at least 8 characters" });
    return;
  }

  const now = new Date();
  const [user] = await db
    .select({ id: usersTable.id, passwordResetExpiry: usersTable.passwordResetExpiry })
    .from(usersTable)
    .where(eq(usersTable.passwordResetToken, token))
    .limit(1);

  if (!user) {
    res.status(400).json({ error: "Invalid or expired reset link" });
    return;
  }

  if (!user.passwordResetExpiry || user.passwordResetExpiry < now) {
    res.status(400).json({ error: "This reset link has expired. Please request a new one." });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);

  await db
    .update(usersTable)
    .set({ passwordHash, passwordResetToken: null, passwordResetExpiry: null })
    .where(eq(usersTable.id, user.id));

  res.json({ message: "Password updated successfully. You can now sign in." });
});

export default router;
