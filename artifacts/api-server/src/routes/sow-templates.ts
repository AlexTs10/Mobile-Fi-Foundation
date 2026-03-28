import { Router, type IRouter } from "express";
import { db } from "@workspace/db";
import {
  sowTemplatesTable,
  sowTemplateLineItemsTable,
  usersTable,
  lineItemsTable,
  jobsTable,
} from "@workspace/db/schema";
import { eq, and, inArray, sql } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";

const router: IRouter = Router();

// ── List templates ────────────────────────────────────────────────────────────
router.get(
  "/",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (_req, res) => {
    const templates = await db
      .select({
        id: sowTemplatesTable.id,
        name: sowTemplatesTable.name,
        createdByUserId: sowTemplatesTable.createdByUserId,
        createdByName: usersTable.name,
        createdAt: sowTemplatesTable.createdAt,
        updatedAt: sowTemplatesTable.updatedAt,
      })
      .from(sowTemplatesTable)
      .leftJoin(usersTable, eq(usersTable.id, sowTemplatesTable.createdByUserId))
      .orderBy(sowTemplatesTable.updatedAt);

    const allItems = await db
      .select({ templateId: sowTemplateLineItemsTable.templateId })
      .from(sowTemplateLineItemsTable);

    const countByTemplate: Record<number, number> = {};
    for (const item of allItems) {
      countByTemplate[item.templateId] = (countByTemplate[item.templateId] ?? 0) + 1;
    }

    res.json(
      templates.map((t) => ({ ...t, lineItemCount: countByTemplate[t.id] ?? 0 }))
    );
  }
);

// ── Get single template with line items ───────────────────────────────────────
router.get(
  "/:id",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    const [template] = await db
      .select()
      .from(sowTemplatesTable)
      .where(eq(sowTemplatesTable.id, id))
      .limit(1);

    if (!template) { res.status(404).json({ error: "Template not found" }); return; }

    const rawItems = await db
      .select()
      .from(sowTemplateLineItemsTable)
      .where(eq(sowTemplateLineItemsTable.templateId, id))
      .orderBy(sowTemplateLineItemsTable.displayOrder, sowTemplateLineItemsTable.id);

    const parentMap = new Map<number, typeof rawItems[0] & { children: typeof rawItems }>();
    const roots: Array<typeof rawItems[0] & { children: typeof rawItems }> = [];

    for (const item of rawItems) {
      if (item.isParent) {
        const node = { ...item, children: [] as typeof rawItems };
        parentMap.set(item.id, node);
        roots.push(node);
      }
    }
    for (const item of rawItems) {
      if (!item.isParent && item.parentId !== null) {
        const parent = parentMap.get(item.parentId);
        if (parent) parent.children.push(item);
      }
    }

    res.json({ ...template, lineItems: roots });
  }
);

// ── Create template ───────────────────────────────────────────────────────────
router.post(
  "/",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const user = req.user!;
    const { name } = req.body as { name?: string };
    if (!name || name.trim().length === 0) {
      res.status(400).json({ error: "name is required" });
      return;
    }
    const [created] = await db
      .insert(sowTemplatesTable)
      .values({ name: name.trim(), createdByUserId: user.id })
      .returning();
    res.status(201).json(created);
  }
);

// ── Update template name ──────────────────────────────────────────────────────
router.patch(
  "/:id",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    const { name } = req.body as { name?: string };
    if (!name || name.trim().length === 0) {
      res.status(400).json({ error: "name is required" });
      return;
    }

    const [updated] = await db
      .update(sowTemplatesTable)
      .set({ name: name.trim(), updatedAt: new Date() })
      .where(eq(sowTemplatesTable.id, id))
      .returning();

    if (!updated) { res.status(404).json({ error: "Template not found" }); return; }
    res.json(updated);
  }
);

// ── Delete template ───────────────────────────────────────────────────────────
router.delete(
  "/:id",
  authenticateToken,
  requireRole("pm", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    const [tmpl] = await db
      .select({ id: sowTemplatesTable.id })
      .from(sowTemplatesTable)
      .where(eq(sowTemplatesTable.id, id))
      .limit(1);
    if (!tmpl) { res.status(404).json({ error: "Template not found" }); return; }

    await db.delete(sowTemplatesTable).where(eq(sowTemplatesTable.id, id));
    res.json({ success: true });
  }
);

// ── Create line item in template ──────────────────────────────────────────────
router.post(
  "/:id/line-items",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const templateId = parseInt(req.params.id);
    if (isNaN(templateId)) { res.status(400).json({ error: "Invalid template id" }); return; }

    const body = req.body as {
      isParent?: boolean;
      trade?: string;
      description?: string;
      quantity?: string | null;
      unit?: string | null;
      pricePerUnit?: string | null;
      parentId?: number | null;
      displayOrder?: number;
    };

    if (!body.trade || body.trade.trim().length === 0) {
      res.status(400).json({ error: "trade is required" });
      return;
    }

    if (body.isParent && body.parentId != null) {
      res.status(400).json({ error: "Parent items must have null parent_id" });
      return;
    }
    if (!body.isParent && body.parentId == null) {
      res.status(400).json({ error: "Child items require a parent_id" });
      return;
    }

    const [tmpl] = await db
      .select({ id: sowTemplatesTable.id })
      .from(sowTemplatesTable)
      .where(eq(sowTemplatesTable.id, templateId))
      .limit(1);
    if (!tmpl) { res.status(404).json({ error: "Template not found" }); return; }

    const [created] = await db
      .insert(sowTemplateLineItemsTable)
      .values({
        templateId,
        isParent: body.isParent ?? false,
        trade: body.trade.trim(),
        description: body.description?.trim() ?? "",
        quantity: body.isParent ? null : (body.quantity ?? null),
        unit: body.isParent ? null : (body.unit ?? null),
        pricePerUnit: body.isParent ? null : (body.pricePerUnit ?? null),
        parentId: body.isParent ? null : (body.parentId ?? null),
        displayOrder: body.displayOrder ?? 0,
      })
      .returning();

    await db
      .update(sowTemplatesTable)
      .set({ updatedAt: new Date() })
      .where(eq(sowTemplatesTable.id, templateId));

    res.status(201).json(created);
  }
);

// ── Update template line item ─────────────────────────────────────────────────
router.patch(
  "/line-items/:id",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    const body = req.body as {
      trade?: string;
      description?: string;
      laborDescription?: string | null;
      quantity?: string | null;
      unit?: string | null;
      pricePerUnit?: string | null;
      materialsQuantity?: string | null;
      materialsUnit?: string | null;
      materialsCostPerUnit?: string | null;
      constructionMaterialsPurchaserType?: string;
      constructionMaterialsDescription?: string | null;
      designMaterialsQuantity?: string | null;
      designMaterialsUnit?: string | null;
      designMaterialsCostPerUnit?: string | null;
      designMaterialsPurchaserType?: string;
      designMaterialsDescription?: string | null;
      placeholderName?: string | null;
      displayOrder?: number;
    };

    const updates: Record<string, unknown> = {};

    if (body.trade !== undefined) updates.trade = body.trade.trim();
    if (body.description !== undefined) updates.description = body.description.trim();
    if (body.laborDescription !== undefined) updates.laborDescription = body.laborDescription;
    if (body.quantity !== undefined) updates.quantity = body.quantity;
    if (body.unit !== undefined) updates.unit = body.unit;
    if (body.pricePerUnit !== undefined) updates.pricePerUnit = body.pricePerUnit;
    if (body.materialsQuantity !== undefined) updates.materialsQuantity = body.materialsQuantity;
    if (body.materialsUnit !== undefined) updates.materialsUnit = body.materialsUnit;
    if (body.materialsCostPerUnit !== undefined) updates.materialsCostPerUnit = body.materialsCostPerUnit;
    if (body.constructionMaterialsPurchaserType !== undefined) updates.constructionMaterialsPurchaserType = body.constructionMaterialsPurchaserType;
    if (body.constructionMaterialsDescription !== undefined) updates.constructionMaterialsDescription = body.constructionMaterialsDescription;
    if (body.designMaterialsQuantity !== undefined) updates.designMaterialsQuantity = body.designMaterialsQuantity;
    if (body.designMaterialsUnit !== undefined) updates.designMaterialsUnit = body.designMaterialsUnit;
    if (body.designMaterialsCostPerUnit !== undefined) updates.designMaterialsCostPerUnit = body.designMaterialsCostPerUnit;
    if (body.designMaterialsPurchaserType !== undefined) updates.designMaterialsPurchaserType = body.designMaterialsPurchaserType;
    if (body.designMaterialsDescription !== undefined) updates.designMaterialsDescription = body.designMaterialsDescription;
    if (body.placeholderName !== undefined) updates.placeholderName = body.placeholderName;
    if (body.displayOrder !== undefined) updates.displayOrder = body.displayOrder;

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: "No fields to update" });
      return;
    }

    const [item] = await db
      .select()
      .from(sowTemplateLineItemsTable)
      .where(eq(sowTemplateLineItemsTable.id, id))
      .limit(1);
    if (!item) { res.status(404).json({ error: "Line item not found" }); return; }

    const [updated] = await db
      .update(sowTemplateLineItemsTable)
      .set(updates)
      .where(eq(sowTemplateLineItemsTable.id, id))
      .returning();

    await db
      .update(sowTemplatesTable)
      .set({ updatedAt: new Date() })
      .where(eq(sowTemplatesTable.id, item.templateId));

    res.json(updated);
  }
);

// ── Delete template line item ─────────────────────────────────────────────────
router.delete(
  "/line-items/:id",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    const [item] = await db
      .select()
      .from(sowTemplateLineItemsTable)
      .where(eq(sowTemplateLineItemsTable.id, id))
      .limit(1);
    if (!item) { res.status(404).json({ error: "Line item not found" }); return; }

    if (item.isParent) {
      await db
        .delete(sowTemplateLineItemsTable)
        .where(
          and(
            eq(sowTemplateLineItemsTable.templateId, item.templateId),
            eq(sowTemplateLineItemsTable.parentId, id)
          )
        );
    }

    await db.delete(sowTemplateLineItemsTable).where(eq(sowTemplateLineItemsTable.id, id));

    await db
      .update(sowTemplatesTable)
      .set({ updatedAt: new Date() })
      .where(eq(sowTemplatesTable.id, item.templateId));

    res.json({ success: true });
  }
);

// ── Load template onto job (also in jobs.ts but easier here as a sub-route) ──
// This is kept in jobs.ts — see load-template endpoint there.

export default router;
