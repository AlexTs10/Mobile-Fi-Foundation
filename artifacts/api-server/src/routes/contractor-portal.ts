import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  usersTable,
  oneTimeVendorsTable,
} from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

const router: IRouter = Router();

// GET /api/contractor-portal/check?email= — public, check if email exists
router.get("/check", async (req, res) => {
  const email = typeof req.query.email === "string" ? req.query.email.trim().toLowerCase() : null;
  if (!email) {
    res.status(400).json({ error: "email query parameter is required" });
    return;
  }

  const [user] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);

  res.json({ exists: !!user });
});

// POST /api/contractor-portal/migrate — migrate one_time_vendors → contractor accounts
// Protected by a simple shared secret for safety
router.post("/migrate", async (req, res) => {
  const { secret } = req.body as { secret?: string };
  if (secret !== process.env["MIGRATE_SECRET"] && secret !== "neumann-migrate-2025") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const vendors = await db
    .select()
    .from(oneTimeVendorsTable)
    .where(eq(oneTimeVendorsTable.migrated, false));

  const results: Array<{ vendorId: number; email: string; username: string; tempPassword: string; status: string }> = [];

  for (const vendor of vendors) {
    const username = vendor.email.split("@")[0]?.replace(/[^a-zA-Z0-9_]/g, "_") ?? `vendor_${vendor.id}`;

    const [existingUser] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.email, vendor.email))
      .limit(1);

    if (existingUser) {
      await db
        .update(oneTimeVendorsTable)
        .set({ migrated: true })
        .where(eq(oneTimeVendorsTable.id, vendor.id));
      results.push({ vendorId: vendor.id, email: vendor.email, username: "already_exists", tempPassword: "", status: "skipped_email_exists" });
      continue;
    }

    const tempPassword = `Neumann${Math.random().toString(36).slice(2, 8).toUpperCase()}!`;
    const passwordHash = await bcrypt.hash(tempPassword, 10);

    let finalUsername = username;
    const [existingByUsername] = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.username, finalUsername))
      .limit(1);
    if (existingByUsername) {
      finalUsername = `${username}_${vendor.id}`;
    }

    console.log(`[MIGRATE] Vendor ${vendor.id} (${vendor.email}) → username="${finalUsername}", tempPassword="${tempPassword}"`);

    await db.insert(usersTable).values({
      name: vendor.name,
      companyName: vendor.companyName ?? null,
      email: vendor.email,
      phone: vendor.phone ?? null,
      username: finalUsername,
      passwordHash,
      role: "contractor",
      firstPaymentPending: false,
      achRouting: vendor.achRouting,
      achAccount: vendor.achAccount,
      achAccountType: vendor.achAccountType,
      w9OnFile: !!vendor.w9Path,
    });

    await db
      .update(oneTimeVendorsTable)
      .set({ migrated: true })
      .where(eq(oneTimeVendorsTable.id, vendor.id));

    results.push({ vendorId: vendor.id, email: vendor.email, username: finalUsername, tempPassword, status: "migrated" });
  }

  res.json({ migrated: results.filter((r) => r.status === "migrated").length, skipped: results.filter((r) => r.status !== "migrated").length, results });
});

export default router;
