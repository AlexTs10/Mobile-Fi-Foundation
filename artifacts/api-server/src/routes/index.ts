import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db/schema";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import jobsRouter from "./jobs.js";
import lineItemsRouter from "./line-items.js";
import invitesRouter from "./invites.js";
import usersRouter from "./users.js";
import drawRequestsRouter from "./draw-requests.js";
import changeOrdersRouter from "./change-orders.js";
import budgetTrackerRouter from "./budget-tracker.js";
import missingLineItemRequestsRouter from "./missing-line-item-requests.js";
import varianceRouter from "./variance.js";
import vendorRouter from "./vendor.js";
import vendorPaymentRequestsRouter from "./vendor-payment-requests.js";
import analyticsRouter from "./analytics.js";
import sowTemplatesRouter from "./sow-templates.js";
import templateCostAccuracyRouter from "./template-cost-accuracy.js";
import contractorPortalRouter from "./contractor-portal.js";
import contractorRequestsRouter from "./contractor-requests.js";
import tradesRouter from "./trades.js";
import contractorSpecialtiesRouter from "./contractor-specialties.js";
import renovationTypesRouter from "./renovation-types.js";
import jobStatusesRouter from "./job-statuses.js";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/jobs", jobsRouter);
router.use("/line-items", lineItemsRouter);
router.use("/invites", invitesRouter);
router.use("/users", usersRouter);
router.use("/draw-requests", drawRequestsRouter);
router.use("/change-orders", changeOrdersRouter);
router.use("/budget-tracker", budgetTrackerRouter);
router.use("/missing-line-item-requests", missingLineItemRequestsRouter);
router.use("/variance", varianceRouter);
router.use("/vendor", vendorRouter);
router.use("/vendor-payment-requests", vendorPaymentRequestsRouter);
router.use("/analytics", analyticsRouter);
router.use("/sow-templates", sowTemplatesRouter);
router.use("/template-cost-accuracy", templateCostAccuracyRouter);
router.use("/contractor-portal", contractorPortalRouter);
router.use("/contractor-requests", contractorRequestsRouter);
router.use("/trades", tradesRouter);
router.use("/contractor-specialties", contractorSpecialtiesRouter);
router.use("/renovation-types", renovationTypesRouter);
router.use("/job-statuses", jobStatusesRouter);

// GET /api/contractors — list all contractors (pm/ops/owner only)
router.get(
  "/contractors",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (_req, res) => {
    const contractors = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        username: usersTable.username,
        email: usersTable.email,
        role: usersTable.role,
        companyName: usersTable.companyName,
        tradeSpecialty: usersTable.tradeSpecialty,
        firstPaymentPending: usersTable.firstPaymentPending,
      })
      .from(usersTable)
      .where(eq(usersTable.role, "contractor"));

    res.json(contractors);
  }
);

// POST /api/admin/seed-defaults — one-time seed for production accounts
// Protected by a static token; safe to call multiple times (upsert-style)
router.post("/admin/seed-defaults", async (req, res) => {
  if (req.headers["x-seed-token"] !== "neumann-seed-2026") {
    res.status(403).json({ error: "Forbidden" });
    return;
  }

  const password = await bcrypt.hash("password123", 10);

  const seeds = [
    { name: "Ethan", email: "ethan@neumann.com", username: "ethan", role: "owner" as const, firstPaymentPending: false },
    { name: "Judson", email: "judson@neumann.com", username: "judson", role: "pm" as const, firstPaymentPending: false },
    { name: "Napoleon", email: "napoleon@neumann.com", username: "napoleon", role: "ops" as const, firstPaymentPending: false },
    { name: "Marcus Johnson", email: "marcus@example.com", username: "marcus", role: "contractor" as const, firstPaymentPending: true, companyName: "Marcus Construction" },
    { name: "Derek Williams", email: "derek@example.com", username: "derek", role: "contractor" as const, firstPaymentPending: false, companyName: "Williams Remodeling" },
  ];

  const created: string[] = [];
  const skipped: string[] = [];

  for (const seed of seeds) {
    const [existing] = await db.select({ id: usersTable.id }).from(usersTable).where(eq(usersTable.email, seed.email)).limit(1);
    if (existing) {
      skipped.push(seed.email);
    } else {
      await db.insert(usersTable).values({ ...seed, passwordHash: password });
      created.push(seed.email);
    }
  }

  res.json({ created, skipped, password: "password123" });
});

export default router;
