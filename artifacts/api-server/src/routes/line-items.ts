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
      laborDescription,
      constructionMaterialsDescription,
      designMaterialsDescription,
      quantity,
      unit,
      pricePerUnit,
      assignedToUserId,
      laborAssignedToUserId,
      placeholderName,
      // Construction materials
      materialsQuantity,
      materialsUnit,
      materialsCostPerUnit,
      constructionMaterialsPurchaserType,
      constructionMaterialsPurchasedBy,
      // Design materials
      designMaterialsQuantity,
      designMaterialsUnit,
      designMaterialsCostPerUnit,
      designMaterialsPurchaserType,
      designMaterialsPurchasedBy,
    } = req.body;

    // laborAssignedToUserId is the authoritative source; keep assignedToUserId in sync
    const effectiveAssignedToUserId = laborAssignedToUserId !== undefined ? laborAssignedToUserId : assignedToUserId;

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
    if (effectiveAssignedToUserId !== undefined || laborAssignedToUserId !== undefined || placeholderName !== undefined) {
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
    if (laborDescription !== undefined) updates.laborDescription = laborDescription || null;
    if (constructionMaterialsDescription !== undefined) updates.constructionMaterialsDescription = constructionMaterialsDescription || null;
    if (designMaterialsDescription !== undefined) updates.designMaterialsDescription = designMaterialsDescription || null;

    // Labor values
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

    // Construction materials values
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

    // Construction purchaser
    if (constructionMaterialsPurchaserType !== undefined) {
      updates.constructionMaterialsPurchaserType = constructionMaterialsPurchaserType;
    }
    if (constructionMaterialsPurchasedBy !== undefined) {
      updates.constructionMaterialsPurchasedBy = constructionMaterialsPurchasedBy ? parseInt(constructionMaterialsPurchasedBy) : null;
    }

    // Design materials values
    const parsedDesQty = designMaterialsQuantity !== undefined
      ? (designMaterialsQuantity === "" || designMaterialsQuantity === null ? null : parseFloat(designMaterialsQuantity))
      : (existing.designMaterialsQuantity !== null ? parseFloat(existing.designMaterialsQuantity) : null);
    const newDesUnit = designMaterialsUnit !== undefined ? (designMaterialsUnit || null) : existing.designMaterialsUnit;
    const parsedDesCpu = designMaterialsCostPerUnit !== undefined
      ? (designMaterialsCostPerUnit === "" || designMaterialsCostPerUnit === null ? null : parseFloat(designMaterialsCostPerUnit))
      : (existing.designMaterialsCostPerUnit !== null ? parseFloat(existing.designMaterialsCostPerUnit) : null);

    if (designMaterialsQuantity !== undefined) updates.designMaterialsQuantity = parsedDesQty !== null ? parsedDesQty.toString() : null;
    if (designMaterialsUnit !== undefined) updates.designMaterialsUnit = newDesUnit;
    if (designMaterialsCostPerUnit !== undefined) updates.designMaterialsCostPerUnit = parsedDesCpu !== null ? parsedDesCpu.toString() : null;

    // Design purchaser
    if (designMaterialsPurchaserType !== undefined) {
      updates.designMaterialsPurchaserType = designMaterialsPurchaserType;
    }
    if (designMaterialsPurchasedBy !== undefined) {
      updates.designMaterialsPurchasedBy = designMaterialsPurchasedBy ? parseInt(designMaterialsPurchasedBy) : null;
    }

    // Recompute totals
    const laborFieldChanged = quantity !== undefined || pricePerUnit !== undefined;
    const constructionChanged = materialsQuantity !== undefined || materialsCostPerUnit !== undefined;
    const designChanged = designMaterialsQuantity !== undefined || designMaterialsCostPerUnit !== undefined;

    if (laborFieldChanged || constructionChanged || designChanged) {
      const laborTotal = newQty * newPpu;

      const constrTotal = (parsedMatQty !== null && parsedMatCpu !== null) ? parsedMatQty * parsedMatCpu : 0;
      updates.materialsTotal = (parsedMatQty !== null && parsedMatCpu !== null)
        ? constrTotal.toFixed(2)
        : null;

      const desTotal = (parsedDesQty !== null && parsedDesCpu !== null) ? parsedDesQty * parsedDesCpu : 0;
      updates.designMaterialsTotal = (parsedDesQty !== null && parsedDesCpu !== null)
        ? desTotal.toFixed(2)
        : null;

      updates.totalBudgeted = (laborTotal + constrTotal + desTotal).toFixed(2);
    }

    // Handle assignment change — laborAssignedToUserId is the source of truth; keep assignedToUserId in sync
    if (effectiveAssignedToUserId !== undefined) {
      const parsedId = effectiveAssignedToUserId ? parseInt(effectiveAssignedToUserId) : null;
      updates.assignedToUserId = parsedId;
      updates.laborAssignedToUserId = parsedId;
    }
    if (placeholderName !== undefined) {
      updates.placeholderName = placeholderName || null;
    }

    // Reassigning from placeholder to real user
    if (effectiveAssignedToUserId && !placeholderName) {
      updates.placeholderName = null;
      const parsedId = parseInt(effectiveAssignedToUserId);
      updates.assignedToUserId = parsedId;
      updates.laborAssignedToUserId = parsedId;

      const jobId = existing.jobId;
      const existing2 = await db
        .select()
        .from(jobAssignmentsTable)
        .where(
          and(
            eq(jobAssignmentsTable.jobId, jobId),
            eq(jobAssignmentsTable.userId, parsedId)
          )
        );

      if (existing2.length === 0) {
        await db
          .insert(jobAssignmentsTable)
          .values({ jobId, userId: parsedId });
      }
    }

    const [updated] = await db
      .update(lineItemsTable)
      .set(updates)
      .where(eq(lineItemsTable.id, lineItemId))
      .returning();

    // Return full record with user name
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
        constructionMaterialsPurchaserType: lineItemsTable.constructionMaterialsPurchaserType,
        constructionMaterialsPurchasedBy: lineItemsTable.constructionMaterialsPurchasedBy,
        designMaterialsQuantity: lineItemsTable.designMaterialsQuantity,
        designMaterialsUnit: lineItemsTable.designMaterialsUnit,
        designMaterialsCostPerUnit: lineItemsTable.designMaterialsCostPerUnit,
        designMaterialsTotal: lineItemsTable.designMaterialsTotal,
        designMaterialsPurchaserType: lineItemsTable.designMaterialsPurchaserType,
        designMaterialsPurchasedBy: lineItemsTable.designMaterialsPurchasedBy,
        assignedToUserId: lineItemsTable.assignedToUserId,
        laborAssignedToUserId: lineItemsTable.laborAssignedToUserId,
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
    .select({ id: lineItemsTable.id, name: lineItemsTable.name, description: lineItemsTable.description, trade: lineItemsTable.trade })
    .from(lineItemsTable)
    .where(eq(lineItemsTable.parentLineItemId, parentId))
    .orderBy(lineItemsTable.description);

  res.json(children);
});

export default router;
