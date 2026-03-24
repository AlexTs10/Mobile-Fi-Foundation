import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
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
        firstPaymentPending: usersTable.firstPaymentPending,
      })
      .from(usersTable)
      .where(eq(usersTable.role, "contractor"));

    res.json(contractors);
  }
);

export default router;
