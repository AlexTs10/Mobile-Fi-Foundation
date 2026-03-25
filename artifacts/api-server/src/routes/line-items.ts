import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  lineItemsTable,
  jobAssignmentsTable,
  usersTable,
} from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

// PATCH /api/line-items/:id — update line item (pm/owner only)
router.patch(
  "/:id",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const lineItemId = parseInt(req.params.id);
    const {
      trade,
      description,
      quantity,
      unit,
      pricePerUnit,
      assignedToUserId,
      placeholderName,
      laborBudget,
      materialsBudget,
    } = req.body;

    // Fetch the existing line item
    const [existing] = await db
      .select()
      .from(lineItemsTable)
      .where(eq(lineItemsTable.id, lineItemId))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Line item not found" });
      return;
    }

    // Reject assignment changes on parent items (those with children)
    if (assignedToUserId !== undefined || placeholderName !== undefined) {
      const [child] = await db
        .select({ id: lineItemsTable.id })
        .from(lineItemsTable)
        .where(eq(lineItemsTable.parentLineItemId, lineItemId))
        .limit(1);

      if (child) {
        res.status(400).json({
          error: "Cannot assign a contractor to a category that has sub-items — assign contractors to the individual sub-items instead",
        });
        return;
      }
    }

    // If both are provided (one as null explicitly), validate
    if (assignedToUserId !== undefined && placeholderName !== undefined) {
      if (assignedToUserId && placeholderName) {
        res.status(400).json({
          error: "Cannot set both assignedToUserId and placeholderName",
        });
        return;
      }
    }

    const updates: Record<string, unknown> = {};
    if (trade !== undefined) updates.trade = trade;
    if (description !== undefined) updates.description = description;
    if (unit !== undefined) updates.unit = unit;

    // Labor/materials split takes priority over qty * ppu
    if (laborBudget !== undefined || materialsBudget !== undefined) {
      const newLabor = laborBudget !== undefined
        ? (laborBudget === "" || laborBudget === null ? null : parseFloat(laborBudget))
        : (existing.laborBudget ? parseFloat(existing.laborBudget) : parseFloat(existing.totalBudgeted ?? "0"));
      const newMaterials = materialsBudget !== undefined
        ? (materialsBudget === "" || materialsBudget === null ? null : parseFloat(materialsBudget))
        : (existing.materialsBudget ? parseFloat(existing.materialsBudget) : null);
      
      const laborVal = newLabor ?? 0;
      const materialsVal = newMaterials ?? 0;
      const total = (laborVal + materialsVal).toFixed(2);
      
      updates.laborBudget = newLabor !== null ? newLabor.toString() : null;
      updates.materialsBudget = newMaterials !== null ? newMaterials.toString() : null;
      updates.totalBudgeted = total;
    } else if (quantity !== undefined || pricePerUnit !== undefined) {
      const qty = quantity != null ? parseFloat(quantity) : parseFloat(existing.quantity);
      const ppu = pricePerUnit != null ? parseFloat(pricePerUnit) : parseFloat(existing.pricePerUnit);
      const total = (qty * ppu).toFixed(2);
      if (quantity !== undefined) updates.quantity = qty.toString();
      if (pricePerUnit !== undefined) updates.pricePerUnit = ppu.toString();
      updates.totalBudgeted = total;
    }

    // Handle assignment change
    if (assignedToUserId !== undefined) {
      updates.assignedToUserId = assignedToUserId ? parseInt(assignedToUserId) : null;
    }
    if (placeholderName !== undefined) {
      updates.placeholderName = placeholderName || null;
    }

    // Reassigning from placeholder to real user
    if (assignedToUserId && !placeholderName) {
      updates.placeholderName = null;
      updates.assignedToUserId = parseInt(assignedToUserId);

      // Create job assignment if it doesn't exist
      const jobId = existing.jobId;
      const existing2 = await db
        .select()
        .from(jobAssignmentsTable)
        .where(
          and(
            eq(jobAssignmentsTable.jobId, jobId),
            eq(jobAssignmentsTable.userId, parseInt(assignedToUserId))
          )
        );

      if (existing2.length === 0) {
        await db
          .insert(jobAssignmentsTable)
          .values({ jobId, userId: parseInt(assignedToUserId) });
      }
    }

    const [updated] = await db
      .update(lineItemsTable)
      .set(updates)
      .where(eq(lineItemsTable.id, lineItemId))
      .returning();

    // Return with user name
    const [full] = await db
      .select({
        id: lineItemsTable.id,
        jobId: lineItemsTable.jobId,
        trade: lineItemsTable.trade,
        description: lineItemsTable.description,
        quantity: lineItemsTable.quantity,
        unit: lineItemsTable.unit,
        pricePerUnit: lineItemsTable.pricePerUnit,
        totalBudgeted: lineItemsTable.totalBudgeted,
        laborBudget: lineItemsTable.laborBudget,
        materialsBudget: lineItemsTable.materialsBudget,
        assignedToUserId: lineItemsTable.assignedToUserId,
        assignedToUserName: usersTable.name,
        placeholderName: lineItemsTable.placeholderName,
        createdAt: lineItemsTable.createdAt,
      })
      .from(lineItemsTable)
      .leftJoin(usersTable, eq(usersTable.id, lineItemsTable.assignedToUserId))
      .where(eq(lineItemsTable.id, lineItemId));

    res.json(full ?? updated);
  }
);

// DELETE /api/line-items/:id — delete a line item and its children (pm/owner only)
router.delete(
  "/:id",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const lineItemId = parseInt(req.params.id);
    if (isNaN(lineItemId)) {
      res.status(400).json({ error: "Invalid line item id" });
      return;
    }

    const [existing] = await db
      .select()
      .from(lineItemsTable)
      .where(eq(lineItemsTable.id, lineItemId))
      .limit(1);

    if (!existing) {
      res.status(404).json({ error: "Line item not found" });
      return;
    }

    // Delete children first
    await db
      .delete(lineItemsTable)
      .where(eq(lineItemsTable.parentLineItemId, lineItemId));

    // Delete the item itself
    await db.delete(lineItemsTable).where(eq(lineItemsTable.id, lineItemId));

    res.status(204).end();
  }
);

// GET /api/line-items/:id/children/public — no auth, child line items for vendor form
router.get("/:id/children/public", async (req, res) => {
  const parentId = parseInt(req.params.id);
  if (isNaN(parentId)) {
    res.status(400).json({ error: "Invalid line item id" });
    return;
  }

  const children = await db
    .select({ id: lineItemsTable.id, description: lineItemsTable.description, trade: lineItemsTable.trade })
    .from(lineItemsTable)
    .where(eq(lineItemsTable.parentLineItemId, parentId))
    .orderBy(lineItemsTable.description);

  res.json(children);
});

export default router;
