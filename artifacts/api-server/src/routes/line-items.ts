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
      materialsQuantity,
      materialsUnit,
      materialsCostPerUnit,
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

    // Determine updated labor values
    const newQty = quantity !== undefined
      ? (quantity === "" || quantity === null ? parseFloat(existing.quantity) : parseFloat(quantity))
      : parseFloat(existing.quantity);
    const newUnit = unit !== undefined ? unit : existing.unit;
    const newPpu = pricePerUnit !== undefined
      ? (pricePerUnit === "" || pricePerUnit === null ? parseFloat(existing.pricePerUnit) : parseFloat(pricePerUnit))
      : parseFloat(existing.pricePerUnit);

    if (quantity !== undefined) updates.quantity = newQty.toString();
    if (unit !== undefined) updates.unit = newUnit;
    if (pricePerUnit !== undefined) updates.pricePerUnit = newPpu.toString();

    // Determine updated materials values
    const parsedMatQty = materialsQuantity !== undefined
      ? (materialsQuantity === "" || materialsQuantity === null ? null : parseFloat(materialsQuantity))
      : (existing.materialsQuantity !== null ? parseFloat(existing.materialsQuantity) : null);
    const newMatUnit = materialsUnit !== undefined ? (materialsUnit || null) : existing.materialsUnit;
    const parsedMatCpu = materialsCostPerUnit !== undefined
      ? (materialsCostPerUnit === "" || materialsCostPerUnit === null ? null : parseFloat(materialsCostPerUnit))
      : (existing.materialsCostPerUnit !== null ? parseFloat(existing.materialsCostPerUnit) : null);

    if (materialsQuantity !== undefined) updates.materialsQuantity = parsedMatQty !== null ? parsedMatQty.toString() : null;
    if (materialsUnit !== undefined) updates.materialsUnit = newMatUnit;
    if (materialsCostPerUnit !== undefined) updates.materialsCostPerUnit = parsedMatCpu !== null ? parsedMatCpu.toString() : null;

    // Recompute totals whenever any of labor or materials fields change
    const laborFieldChanged = quantity !== undefined || pricePerUnit !== undefined;
    const materialsFieldChanged = materialsQuantity !== undefined || materialsCostPerUnit !== undefined;

    if (laborFieldChanged || materialsFieldChanged) {
      const laborTotal = newQty * newPpu;
      const matTotal = (parsedMatQty !== null && parsedMatCpu !== null)
        ? parsedMatQty * parsedMatCpu
        : 0;
      updates.materialsTotal = parsedMatQty !== null && parsedMatCpu !== null
        ? (parsedMatQty * parsedMatCpu).toFixed(2)
        : null;
      updates.totalBudgeted = (laborTotal + matTotal).toFixed(2);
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
        materialsQuantity: lineItemsTable.materialsQuantity,
        materialsUnit: lineItemsTable.materialsUnit,
        materialsCostPerUnit: lineItemsTable.materialsCostPerUnit,
        materialsTotal: lineItemsTable.materialsTotal,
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
