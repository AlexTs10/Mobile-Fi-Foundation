import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import { jobsTable, jobAssignmentsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import { authenticateToken } from "../middlewares/auth.js";

const router: IRouter = Router();

router.get("/", authenticateToken, async (req, res) => {
  const user = req.user!;

  if (user.role === "contractor") {
    const assignments = await db
      .select({ jobId: jobAssignmentsTable.jobId })
      .from(jobAssignmentsTable)
      .where(eq(jobAssignmentsTable.userId, user.id));

    const jobIds = assignments.map((a) => a.jobId);

    if (jobIds.length === 0) {
      res.json([]);
      return;
    }

    const jobs = await db
      .select()
      .from(jobsTable)
      .where(eq(jobsTable.id, jobIds[0]));

    res.json(jobs);
    return;
  }

  const jobs = await db.select().from(jobsTable);
  res.json(jobs);
});

export default router;
