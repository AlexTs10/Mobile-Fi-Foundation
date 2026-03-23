import { Router, type IRouter } from "express";
import { v4 as uuidv4 } from "uuid";
import { db } from "@workspace/db";
import { invitesTable, jobsTable, lineItemsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

// POST /api/invites — create invite (pm/owner only)
router.post(
  "/",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const { jobId, lineItemId } = req.body;

    if (!jobId) {
      res.status(400).json({ error: "jobId is required" });
      return;
    }

    const token = uuidv4();

    const [invite] = await db
      .insert(invitesTable)
      .values({
        token,
        jobId: parseInt(jobId),
        lineItemId: lineItemId ? parseInt(lineItemId) : null,
        createdByUserId: req.user!.id,
      })
      .returning();

    // Build invite URL — use REPLIT_DOMAINS if available, otherwise relative
    const host = process.env.REPLIT_DOMAINS
      ? `https://${process.env.REPLIT_DOMAINS.split(",")[0]}`
      : "";
    const inviteUrl = `${host}/register/${token}`;

    res.status(201).json({ token, inviteUrl });
  }
);

// GET /api/invites/:token — get invite context (public)
router.get("/:token", async (req, res) => {
  const { token } = req.params;

  const [invite] = await db
    .select()
    .from(invitesTable)
    .where(eq(invitesTable.token, token))
    .limit(1);

  if (!invite || invite.used) {
    res.status(404).json({ error: "Invite not found or already used" });
    return;
  }

  const [job] = await db
    .select()
    .from(jobsTable)
    .where(eq(jobsTable.id, invite.jobId!))
    .limit(1);

  if (!job) {
    res.status(404).json({ error: "Associated job not found" });
    return;
  }

  let lineItemTrade: string | null = null;
  if (invite.lineItemId) {
    const [lineItem] = await db
      .select()
      .from(lineItemsTable)
      .where(eq(lineItemsTable.id, invite.lineItemId))
      .limit(1);
    if (lineItem) lineItemTrade = lineItem.trade;
  }

  res.json({
    jobAddress: job.address,
    lineItemTrade,
    jobId: job.id,
  });
});

export default router;
