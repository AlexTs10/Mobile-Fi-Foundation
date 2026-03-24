import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { oneTimeVendorsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";

const router: IRouter = Router();

// GET /api/vendor/lookup?email= — public, no auth
router.get("/lookup", async (req, res) => {
  const email = typeof req.query.email === "string" ? req.query.email.trim().toLowerCase() : "";
  if (!email) {
    res.status(400).json({ error: "email query parameter is required" });
    return;
  }

  const [vendor] = await db
    .select({
      id: oneTimeVendorsTable.id,
      name: oneTimeVendorsTable.name,
      companyName: oneTimeVendorsTable.companyName,
    })
    .from(oneTimeVendorsTable)
    .where(eq(oneTimeVendorsTable.email, email))
    .limit(1);

  if (vendor) {
    res.json({ is_returning: true, name: vendor.name, companyName: vendor.companyName });
  } else {
    res.json({ is_returning: false });
  }
});

export default router;
