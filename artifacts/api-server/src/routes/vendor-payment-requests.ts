import { Router, type IRouter } from "express";
import multer from "multer";
import { db } from "@workspace/db";
import {
  oneTimeVendorsTable,
  vendorPaymentRequestsTable,
  jobsTable,
  lineItemsTable,
  drawRequestsTable,
  drawRequestLineItemsTable,
  auditLogTable,
  usersTable,
  changeOrdersTable,
} from "@workspace/db/schema";
import { eq, and, sql, desc } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";
import crypto from "node:crypto";

const router: IRouter = Router();
const upload = multer({ storage: multer.memoryStorage() });
const guestRequestTokens = new Map<string, { jobId: number; createdAt: number }>();

function uploadInvoiceToGoogleDrive(file: Express.Multer.File): string {
  console.log(`[TODO] Upload invoice to Google Drive: ${file.originalname} (${file.size} bytes)`);
  return `TODO:google-drive:invoice:${Date.now()}-${file.originalname}`;
}

async function getLineItemAuthorized(lineItemId: number): Promise<number> {
  const [li] = await db
    .select({ totalBudgeted: lineItemsTable.totalBudgeted })
    .from(lineItemsTable)
    .where(eq(lineItemsTable.id, lineItemId))
    .limit(1);
  if (!li) return 0;

  const [coRow] = await db
    .select({ total: sql<string>`coalesce(sum(${changeOrdersTable.amountRequested}::numeric), 0)` })
    .from(changeOrdersTable)
    .where(and(eq(changeOrdersTable.lineItemId, lineItemId), eq(changeOrdersTable.status, "approved")));

  return parseFloat(li.totalBudgeted) + parseFloat(coRow?.total ?? "0");
}

// ─── AUTHENTICATED CONTRACTOR ROUTE — payment request submission ─────────────

// POST /api/vendor-payment-requests — authenticated contractor submits payment request
router.post(
  "/",
  authenticateToken,
  upload.single("invoice"),
  async (req, res) => {
    const user = req.user!;
    const { job_address, job_id, description, amount_requested, work_start_date, work_end_date } = req.body;
    const jobAddress = String(job_address ?? job_id ?? "").trim();
    const descriptionText = String(description ?? "").trim();
    const amountText = String(amount_requested ?? "").trim();
    const workStartDate = work_start_date ? String(work_start_date).trim() : null;
    const workEndDate = work_end_date ? String(work_end_date).trim() : null;

    if (!jobAddress || !descriptionText || !amountText) {
      res.status(400).json({ error: "job_address, description, and amount_requested are required" });
      return;
    }

    if (descriptionText.length < 20) {
      res.status(400).json({ error: "Description must be at least 20 characters" });
      return;
    }

    const amount = parseFloat(amountText);
    if (isNaN(amount) || amount <= 0) {
      res.status(400).json({ error: "amount_requested must be a positive number" });
      return;
    }

    if (!workStartDate || !workEndDate) {
      res.status(400).json({ error: "work_start_date and work_end_date are required" });
      return;
    }

    const invoicePath = req.file ? uploadInvoiceToGoogleDrive(req.file) : null;

    const [vpr] = await db
      .insert(vendorPaymentRequestsTable)
      .values({
        submittedByUserId: user.id,
        vendorId: null,
        jobId: null,
        jobAddress,
        lineItemId: null,
        description: descriptionText,
        amountRequested: amount.toFixed(2),
        invoicePath,
        status: "pending",
        createdNewLineItem: false,
        workStartDate,
        workEndDate,
      })
      .returning();

    res.status(201).json({ success: true, id: vpr.id });
  }
);

// ─── AUTHENTICATED ROUTES — PM / OPS / OWNER ─────────────────────────────────

// GET /api/vendor-payment-requests
router.get("/", authenticateToken, requireRole("pm", "ops", "owner"), async (req, res) => {
  const status = typeof req.query.status === "string" ? req.query.status : "all";

  const rows = await db
    .select({
      id: vendorPaymentRequestsTable.id,
      submittedByUserId: vendorPaymentRequestsTable.submittedByUserId,
      vendorId: vendorPaymentRequestsTable.vendorId,
      contractorName: usersTable.name,
      contractorCompany: usersTable.companyName,
      contractorEmail: usersTable.email,
      contractorPhone: usersTable.phone,
      legacyVendorName: oneTimeVendorsTable.name,
      legacyVendorCompany: oneTimeVendorsTable.companyName,
      legacyVendorEmail: oneTimeVendorsTable.email,
      legacyVendorPhone: oneTimeVendorsTable.phone,
      jobId: vendorPaymentRequestsTable.jobId,
      jobAddressTyped: vendorPaymentRequestsTable.jobAddress,
      jobAddressFromJob: jobsTable.address,
      description: vendorPaymentRequestsTable.description,
      amountRequested: vendorPaymentRequestsTable.amountRequested,
      invoicePath: vendorPaymentRequestsTable.invoicePath,
      status: vendorPaymentRequestsTable.status,
      rejectionReason: vendorPaymentRequestsTable.rejectionReason,
      lineItemId: vendorPaymentRequestsTable.lineItemId,
      createdNewLineItem: vendorPaymentRequestsTable.createdNewLineItem,
      priceComparison: vendorPaymentRequestsTable.priceComparison,
      workStartDate: vendorPaymentRequestsTable.workStartDate,
      workEndDate: vendorPaymentRequestsTable.workEndDate,
      splitCount: vendorPaymentRequestsTable.splitCount,
      createdAt: vendorPaymentRequestsTable.createdAt,
      approvedByUserId: vendorPaymentRequestsTable.approvedByUserId,
    })
    .from(vendorPaymentRequestsTable)
    .leftJoin(usersTable, eq(usersTable.id, vendorPaymentRequestsTable.submittedByUserId))
    .leftJoin(oneTimeVendorsTable, eq(oneTimeVendorsTable.id, vendorPaymentRequestsTable.vendorId))
    .leftJoin(jobsTable, eq(jobsTable.id, vendorPaymentRequestsTable.jobId))
    .orderBy(desc(vendorPaymentRequestsTable.createdAt));

  const normalized = rows.map((r) => ({
    id: r.id,
    submittedByUserId: r.submittedByUserId,
    vendorId: r.vendorId,
    vendorName: r.contractorName ?? r.legacyVendorName ?? "Unknown",
    vendorCompany: r.contractorCompany ?? r.legacyVendorCompany ?? null,
    vendorEmail: r.contractorEmail ?? r.legacyVendorEmail ?? "",
    vendorPhone: r.contractorPhone ?? r.legacyVendorPhone ?? null,
    jobId: r.jobId,
    jobAddress: r.jobAddressTyped ?? r.jobAddressFromJob ?? null,
    description: r.description,
    amountRequested: r.amountRequested,
    invoicePath: r.invoicePath,
    status: r.status,
    rejectionReason: r.rejectionReason,
    lineItemId: r.lineItemId,
    createdNewLineItem: r.createdNewLineItem,
    priceComparison: r.priceComparison ?? null,
    workStartDate: r.workStartDate ?? null,
    workEndDate: r.workEndDate ?? null,
    splitCount: r.splitCount ?? null,
    createdAt: r.createdAt,
    approvedByUserId: r.approvedByUserId,
  }));

  const filtered = status === "all" ? normalized : normalized.filter((r) => r.status === status);
  res.json(filtered);
});

// GET /api/vendor-payment-requests/vendors/list — contractor accounts
router.get("/vendors/list", authenticateToken, requireRole("pm", "ops", "owner"), async (req, res) => {
  const contractors = await db
    .select({
      id: usersTable.id,
      name: usersTable.name,
      companyName: usersTable.companyName,
      email: usersTable.email,
      phone: usersTable.phone,
      firstPaymentPending: usersTable.firstPaymentPending,
      createdAt: usersTable.createdAt,
      requestCount: sql<number>`count(${vendorPaymentRequestsTable.id})::int`,
      totalApproved: sql<number>`coalesce(sum(case when ${vendorPaymentRequestsTable.status} = 'approved' then ${vendorPaymentRequestsTable.amountRequested}::numeric else 0 end), 0)::float`,
    })
    .from(usersTable)
    .leftJoin(vendorPaymentRequestsTable, eq(vendorPaymentRequestsTable.submittedByUserId, usersTable.id))
    .where(eq(usersTable.role, "contractor"))
    .groupBy(
      usersTable.id,
      usersTable.name,
      usersTable.companyName,
      usersTable.email,
      usersTable.phone,
      usersTable.firstPaymentPending,
      usersTable.createdAt
    )
    .orderBy(desc(usersTable.createdAt));

  res.json(contractors);
});

// POST /api/vendor-payment-requests/guest-link — create a shareable portal link
router.post("/guest-link", authenticateToken, requireRole("pm", "ops", "owner"), async (req, res) => {
  const rawJobId = req.body.jobId;
  const jobId = rawJobId !== undefined && rawJobId !== null && rawJobId !== "" ? Number(rawJobId) : null;

  if (jobId !== null && (!Number.isInteger(jobId) || jobId <= 0)) {
    res.status(400).json({ error: "Invalid jobId" });
    return;
  }

  const token = crypto.randomUUID();
  guestRequestTokens.set(token, { jobId: jobId ?? 0, createdAt: Date.now() });

  const baseUrl = `${req.protocol}://${req.get("host")}`;
  const jobParam = jobId ? `&job_id=${jobId}` : "";
  res.json({ link: `${baseUrl}/contractor-portal?token=${token}${jobParam}`, token });
});

// GET /api/vendor-payment-requests/:id
router.get("/:id", authenticateToken, requireRole("pm", "ops", "owner"), async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid id" });
    return;
  }

  const [row] = await db
    .select({
      id: vendorPaymentRequestsTable.id,
      submittedByUserId: vendorPaymentRequestsTable.submittedByUserId,
      vendorId: vendorPaymentRequestsTable.vendorId,
      contractorName: usersTable.name,
      contractorCompany: usersTable.companyName,
      contractorEmail: usersTable.email,
      contractorPhone: usersTable.phone,
      legacyVendorName: oneTimeVendorsTable.name,
      legacyVendorCompany: oneTimeVendorsTable.companyName,
      legacyVendorEmail: oneTimeVendorsTable.email,
      legacyVendorPhone: oneTimeVendorsTable.phone,
      legacyVendorAchRouting: oneTimeVendorsTable.achRouting,
      legacyVendorAchAccount: oneTimeVendorsTable.achAccount,
      legacyVendorAchAccountType: oneTimeVendorsTable.achAccountType,
      legacyVendorW9Path: oneTimeVendorsTable.w9Path,
      jobId: vendorPaymentRequestsTable.jobId,
      jobAddressTyped: vendorPaymentRequestsTable.jobAddress,
      jobAddressFromJob: jobsTable.address,
      description: vendorPaymentRequestsTable.description,
      amountRequested: vendorPaymentRequestsTable.amountRequested,
      invoicePath: vendorPaymentRequestsTable.invoicePath,
      status: vendorPaymentRequestsTable.status,
      rejectionReason: vendorPaymentRequestsTable.rejectionReason,
      lineItemId: vendorPaymentRequestsTable.lineItemId,
      createdNewLineItem: vendorPaymentRequestsTable.createdNewLineItem,
      priceComparison: vendorPaymentRequestsTable.priceComparison,
      workStartDate: vendorPaymentRequestsTable.workStartDate,
      workEndDate: vendorPaymentRequestsTable.workEndDate,
      approvedByUserId: vendorPaymentRequestsTable.approvedByUserId,
      createdAt: vendorPaymentRequestsTable.createdAt,
    })
    .from(vendorPaymentRequestsTable)
    .leftJoin(usersTable, eq(usersTable.id, vendorPaymentRequestsTable.submittedByUserId))
    .leftJoin(oneTimeVendorsTable, eq(oneTimeVendorsTable.id, vendorPaymentRequestsTable.vendorId))
    .leftJoin(jobsTable, eq(jobsTable.id, vendorPaymentRequestsTable.jobId))
    .where(eq(vendorPaymentRequestsTable.id, id))
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Vendor payment request not found" });
    return;
  }

  res.json({
    id: row.id,
    submittedByUserId: row.submittedByUserId,
    vendorId: row.vendorId,
    vendorName: row.contractorName ?? row.legacyVendorName ?? "Unknown",
    vendorCompany: row.contractorCompany ?? row.legacyVendorCompany ?? null,
    vendorEmail: row.contractorEmail ?? row.legacyVendorEmail ?? "",
    vendorPhone: row.contractorPhone ?? row.legacyVendorPhone ?? null,
    vendorAchRouting: row.legacyVendorAchRouting ?? null,
    vendorAchAccount: row.legacyVendorAchAccount ?? null,
    vendorAchAccountType: row.legacyVendorAchAccountType ?? null,
    vendorW9Path: row.legacyVendorW9Path ?? null,
    jobId: row.jobId,
    jobAddress: row.jobAddressTyped ?? row.jobAddressFromJob ?? null,
    description: row.description,
    amountRequested: row.amountRequested,
    invoicePath: row.invoicePath,
    status: row.status,
    rejectionReason: row.rejectionReason,
    lineItemId: row.lineItemId,
    createdNewLineItem: row.createdNewLineItem,
    priceComparison: row.priceComparison ?? null,
    workStartDate: row.workStartDate ?? null,
    workEndDate: row.workEndDate ?? null,
    approvedByUserId: row.approvedByUserId,
    createdAt: row.createdAt,
  });
});

// PATCH /api/vendor-payment-requests/:id/approve
router.patch(
  "/:id/approve",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const user = req.user!;
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const [vpr] = await db
      .select()
      .from(vendorPaymentRequestsTable)
      .where(eq(vendorPaymentRequestsTable.id, id))
      .limit(1);

    if (!vpr) {
      res.status(404).json({ error: "Vendor payment request not found" });
      return;
    }
    if (vpr.status !== "pending") {
      res.status(400).json({ error: "Only pending vendor payment requests can be approved" });
      return;
    }

    const { line_item_id, new_line_item, job_id: bodyJobId, pm_start_date, pm_end_date } = req.body;
    const pmStartDate = pm_start_date ? String(pm_start_date).trim() : null;
    const pmEndDate = pm_end_date ? String(pm_end_date).trim() : null;

    if (!line_item_id && !new_line_item) {
      res.status(400).json({
        error: "You must assign this payment to a budget line item before approving",
      });
      return;
    }

    // Resolve job ID: prefer job_id from body (PM re-match), fall back to vpr.jobId
    let resolvedJobId: number;
    const parsedBodyJobId = parseInt(String(bodyJobId ?? ""));
    if (bodyJobId && !isNaN(parsedBodyJobId) && parsedBodyJobId > 0) {
      resolvedJobId = parsedBodyJobId;
    } else if (vpr.jobId !== null) {
      resolvedJobId = vpr.jobId;
    } else {
      res.status(400).json({
        error: "job_id is required when the payment request has no job assigned",
      });
      return;
    }

    const amountRequested = parseFloat(vpr.amountRequested);
    let resolvedLineItemId: number;
    let createdNewLineItem = false;
    let priceComparison: "match" | "over" | "under" | "missing";

    if (line_item_id) {
      const parsedLi = parseInt(String(line_item_id));
      if (isNaN(parsedLi)) {
        res.status(400).json({ error: "Invalid line_item_id" });
        return;
      }

      const [li] = await db
        .select()
        .from(lineItemsTable)
        .where(and(eq(lineItemsTable.id, parsedLi), eq(lineItemsTable.jobId, resolvedJobId)))
        .limit(1);

      if (!li) {
        res.status(400).json({ error: "Line item not found or does not belong to this job" });
        return;
      }

      const totalAuthorized = await getLineItemAuthorized(parsedLi);

      if (amountRequested > totalAuthorized + 0.005) {
        // Over budget — create auto-approved change order for the difference
        priceComparison = "over";
        const overAmount = amountRequested - totalAuthorized;

        await db.insert(changeOrdersTable).values({
          lineItemId: parsedLi,
          jobId: resolvedJobId,
          requestedByUserId: user.id,
          amountRequested: overAmount.toFixed(2),
          trade: li.trade,
          description: `Auto change order: vendor payment request #${vpr.id} exceeds authorized budget by $${overAmount.toFixed(2)}`,
          status: "approved",
          adminInitiated: true,
          adminInitiatedBy: user.id,
          adminReason: `Vendor payment request #${vpr.id} approved by ${user.name} — amount exceeded authorized budget`,
        });
      } else if (Math.abs(amountRequested - totalAuthorized) <= 0.005) {
        priceComparison = "match";
      } else {
        priceComparison = "under";
      }

      resolvedLineItemId = parsedLi;
      createdNewLineItem = false;
    } else {
      // Create new post-SOW line item
      priceComparison = "missing";
      const { trade, name, description, quantity, unit, price_per_unit, parent_line_item_id, new_parent_trade } = new_line_item ?? {};

      if (!trade || quantity == null || !unit || price_per_unit == null) {
        res.status(400).json({
          error: "new_line_item requires trade, quantity, unit, and price_per_unit",
        });
        return;
      }

      const trimmedName = name ? String(name).trim() : "";
      if (!trimmedName || trimmedName.length < 2) {
        res.status(400).json({
          error: "new_line_item requires a name of at least 2 characters",
        });
        return;
      }

      const qty = parseFloat(String(quantity));
      const ppu = parseFloat(String(price_per_unit));

      if (isNaN(qty) || qty <= 0 || isNaN(ppu) || ppu <= 0) {
        res.status(400).json({ error: "quantity and price_per_unit must be positive numbers" });
        return;
      }

      const total = (qty * ppu).toFixed(2);

      // If a new parent trade group is requested, create it first
      let resolvedParentId: number | null = parent_line_item_id ? parseInt(String(parent_line_item_id)) : null;
      if (new_parent_trade && String(new_parent_trade).trim()) {
        const [newParent] = await db
          .insert(lineItemsTable)
          .values({
            jobId: resolvedJobId,
            parentLineItemId: null,
            trade: String(new_parent_trade).trim(),
            description: String(new_parent_trade).trim(),
            quantity: "1",
            unit: "ls",
            pricePerUnit: "0.00",
            totalBudgeted: "0.00",
            wasMissingFromSow: true,
            postSowAddition: true,
            postSowReason: "New trade group created from vendor payment request approval",
            addedByUserId: user.id,
          })
          .returning();
        resolvedParentId = newParent.id;
      }

      const [newLi] = await db
        .insert(lineItemsTable)
        .values({
          jobId: resolvedJobId,
          parentLineItemId: resolvedParentId,
          trade: trade.trim(),
          name: trimmedName,
          description: description ? String(description).trim() : "",
          quantity: qty.toString(),
          unit: unit.trim(),
          pricePerUnit: ppu.toFixed(2),
          totalBudgeted: total,
          wasMissingFromSow: true,
          postSowAddition: true,
          postSowReason: "Created from vendor payment request",
          addedByUserId: user.id,
          assignedToUserId: vpr.submittedByUserId ?? undefined,
        })
        .returning();

      resolvedLineItemId = newLi.id;
      createdNewLineItem = true;
    }

    // Assign the resolved line item to whoever submitted the vendor payment request
    if (vpr.submittedByUserId) {
      await db
        .update(lineItemsTable)
        .set({ assignedToUserId: vpr.submittedByUserId })
        .where(eq(lineItemsTable.id, resolvedLineItemId));
    }

    // Create a synthetic draw request so budget tracker reflects the payment
    const [dr] = await db
      .insert(drawRequestsTable)
      .values({
        jobId: resolvedJobId,
        submittedByUserId: vpr.submittedByUserId ?? user.id,
        status: "paid",
        workCompletedDescription: vpr.description,
        totalAmount: vpr.amountRequested,
        firstPaymentAchAttached: false,
      })
      .returning();

    await db.insert(drawRequestLineItemsTable).values({
      drawRequestId: dr.id,
      lineItemId: resolvedLineItemId,
      percentRequested: "100",
      dollarAmount: vpr.amountRequested,
      approvalStatus: "approved",
      approvedAmount: vpr.amountRequested,
      contractorStartDate: vpr.workStartDate ?? null,
      contractorEndDate: vpr.workEndDate ?? null,
      verifiedStartDate: pmStartDate ?? null,
      verifiedEndDate: pmEndDate ?? null,
      datesVerifiedAt: pmStartDate ? new Date() : null,
    });

    await db
      .update(vendorPaymentRequestsTable)
      .set({
        status: "approved",
        approvedByUserId: user.id,
        jobId: resolvedJobId,
        lineItemId: resolvedLineItemId,
        createdNewLineItem,
        priceComparison,
      })
      .where(eq(vendorPaymentRequestsTable.id, id));

    await db.insert(auditLogTable).values({
      userId: user.id,
      action: "vendor_payment_request_approved",
      recordType: "vendor_payment_request",
      recordId: id,
    });

    res.json({ success: true, priceComparison });
  }
);

// POST /api/vendor-payment-requests/:id/split-approve
router.post(
  "/:id/split-approve",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const user = req.user!;
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    const [vpr] = await db
      .select()
      .from(vendorPaymentRequestsTable)
      .where(eq(vendorPaymentRequestsTable.id, id))
      .limit(1);

    if (!vpr) { res.status(404).json({ error: "Vendor payment request not found" }); return; }
    if (vpr.status !== "pending") {
      res.status(400).json({ error: "Only pending requests can be split-approved" });
      return;
    }

    const { items } = req.body as {
      items: Array<{
        description: string;
        amount: number;
        job_id?: number;
        line_item_id?: number;
        new_line_item?: {
          parent_line_item_id?: number;
          new_parent_trade?: string;
          trade: string;
          name: string;
          description: string;
          quantity: number;
          unit: string;
          price_per_unit: number;
        };
      }>;
    };

    if (!Array.isArray(items) || items.length < 2) {
      res.status(400).json({ error: "Split must have at least 2 items" });
      return;
    }

    const totalRequested = parseFloat(vpr.amountRequested);
    const allocatedTotal = items.reduce((sum, it) => sum + Number(it.amount), 0);
    if (Math.abs(allocatedTotal - totalRequested) > 0.005) {
      res.status(400).json({
        error: `Split item amounts (${allocatedTotal.toFixed(2)}) must equal original amount (${totalRequested.toFixed(2)})`,
      });
      return;
    }

    // Create a single draw request for this split-approved payment
    const [dr] = await db
      .insert(drawRequestsTable)
      .values({
        jobId: vpr.jobId ?? (items[0].job_id ? parseInt(String(items[0].job_id)) : null) ?? 0,
        submittedByUserId: vpr.submittedByUserId ?? user.id,
        status: "approved",
        workCompletedDescription: vpr.description,
        totalAmount: vpr.amountRequested,
        firstPaymentAchAttached: false,
      })
      .returning();

    let firstLineItemId: number | null = null;

    for (const item of items) {
      const itemAmount = Number(item.amount);
      const resolvedJobId: number = item.job_id
        ? parseInt(String(item.job_id))
        : vpr.jobId ?? 0;

      let resolvedLineItemId: number;

      if (item.line_item_id) {
        const parsedLi = parseInt(String(item.line_item_id));
        const totalAuthorized = await getLineItemAuthorized(parsedLi);

        if (itemAmount > totalAuthorized + 0.005) {
          const overAmount = itemAmount - totalAuthorized;
          const [li] = await db.select({ trade: lineItemsTable.trade }).from(lineItemsTable).where(eq(lineItemsTable.id, parsedLi)).limit(1);
          await db.insert(changeOrdersTable).values({
            lineItemId: parsedLi,
            jobId: resolvedJobId,
            requestedByUserId: user.id,
            amountRequested: overAmount.toFixed(2),
            trade: li?.trade ?? "",
            description: `Auto CO: split item from vendor payment #${vpr.id} exceeds authorized budget by $${overAmount.toFixed(2)}`,
            status: "approved",
            adminInitiated: true,
            adminInitiatedBy: user.id,
            adminReason: `Split payment approved by ${user.name}`,
          });
        }
        resolvedLineItemId = parsedLi;
      } else if (item.new_line_item) {
        const nl = item.new_line_item;
        const qty = parseFloat(String(nl.quantity));
        const ppu = parseFloat(String(nl.price_per_unit));
        const total = (qty * ppu).toFixed(2);

        let resolvedParentId: number | null = nl.parent_line_item_id ? parseInt(String(nl.parent_line_item_id)) : null;
        if (nl.new_parent_trade && String(nl.new_parent_trade).trim()) {
          const [newParent] = await db.insert(lineItemsTable).values({
            jobId: resolvedJobId,
            parentLineItemId: null,
            trade: String(nl.new_parent_trade).trim(),
            description: String(nl.new_parent_trade).trim(),
            quantity: "1",
            unit: "ls",
            pricePerUnit: "0.00",
            totalBudgeted: "0.00",
            wasMissingFromSow: true,
            postSowAddition: true,
            postSowReason: "New trade group created from split payment approval",
            addedByUserId: user.id,
          }).returning();
          resolvedParentId = newParent.id;
        }

        const [newLi] = await db.insert(lineItemsTable).values({
          jobId: resolvedJobId,
          parentLineItemId: resolvedParentId,
          trade: nl.trade.trim(),
          name: nl.name.trim(),
          description: nl.description ? String(nl.description).trim() : "",
          quantity: qty.toString(),
          unit: nl.unit.trim(),
          pricePerUnit: ppu.toFixed(2),
          totalBudgeted: total,
          wasMissingFromSow: true,
          postSowAddition: true,
          postSowReason: "Created from split vendor payment approval",
          addedByUserId: user.id,
          assignedToUserId: vpr.submittedByUserId ?? undefined,
        }).returning();

        resolvedLineItemId = newLi.id;
      } else {
        res.status(400).json({ error: "Each split item requires line_item_id or new_line_item" });
        return;
      }

      if (!firstLineItemId) firstLineItemId = resolvedLineItemId;

      await db.insert(drawRequestLineItemsTable).values({
        drawRequestId: dr.id,
        lineItemId: resolvedLineItemId,
        percentRequested: "100",
        dollarAmount: itemAmount.toFixed(2),
        approvalStatus: "approved",
        approvedAmount: itemAmount.toFixed(2),
        contractorStartDate: vpr.workStartDate ?? null,
        contractorEndDate: vpr.workEndDate ?? null,
      });
    }

    await db
      .update(vendorPaymentRequestsTable)
      .set({
        status: "approved",
        approvedByUserId: user.id,
        splitCount: items.length,
        lineItemId: firstLineItemId,
        drawRequestId: dr.id,
      })
      .where(eq(vendorPaymentRequestsTable.id, id));

    await db.insert(auditLogTable).values({
      userId: user.id,
      action: "payment_request_split_approved",
      recordType: "vendor_payment_request",
      recordId: id,
    });

    res.json({ success: true, splitCount: items.length });
  }
);

// PATCH /api/vendor-payment-requests/:id/reject
router.patch(
  "/:id/reject",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const user = req.user!;
    const id = parseInt(req.params.id);
    if (isNaN(id)) {
      res.status(400).json({ error: "Invalid id" });
      return;
    }

    const [vpr] = await db
      .select()
      .from(vendorPaymentRequestsTable)
      .where(eq(vendorPaymentRequestsTable.id, id))
      .limit(1);

    if (!vpr) {
      res.status(404).json({ error: "Vendor payment request not found" });
      return;
    }
    if (vpr.status !== "pending") {
      res.status(400).json({ error: "Only pending vendor payment requests can be rejected" });
      return;
    }

    const { rejection_reason } = req.body;

    await db
      .update(vendorPaymentRequestsTable)
      .set({
        status: "rejected",
        rejectionReason: rejection_reason?.trim() || null,
      })
      .where(eq(vendorPaymentRequestsTable.id, id));

    await db.insert(auditLogTable).values({
      userId: user.id,
      action: "vendor_payment_request_rejected",
      recordType: "vendor_payment_request",
      recordId: id,
    });

    res.json({ success: true });
  }
);

// GET /api/vendor-payment-requests/line-item-budget/:lineItemId — budget info for price comparison
router.get(
  "/line-item-budget/:lineItemId",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const lineItemId = parseInt(req.params.lineItemId);
    if (isNaN(lineItemId)) {
      res.status(400).json({ error: "Invalid lineItemId" });
      return;
    }

    const [li] = await db
      .select()
      .from(lineItemsTable)
      .where(eq(lineItemsTable.id, lineItemId))
      .limit(1);

    if (!li) {
      res.status(404).json({ error: "Line item not found" });
      return;
    }

    const [coRow] = await db
      .select({ total: sql<string>`coalesce(sum(${changeOrdersTable.amountRequested}::numeric), 0)` })
      .from(changeOrdersTable)
      .where(and(eq(changeOrdersTable.lineItemId, lineItemId), eq(changeOrdersTable.status, "approved")));

    const [drawnRow] = await db
      .select({ total: sql<string>`coalesce(sum(${drawRequestLineItemsTable.approvedAmount}::numeric), 0)` })
      .from(drawRequestLineItemsTable)
      .where(and(
        eq(drawRequestLineItemsTable.lineItemId, lineItemId),
        eq(drawRequestLineItemsTable.approvalStatus, "approved")
      ));

    const totalBudgeted = parseFloat(li.totalBudgeted);
    const approvedCOTotal = parseFloat(coRow?.total ?? "0");
    const totalAuthorized = totalBudgeted + approvedCOTotal;
    const totalDrawn = parseFloat(drawnRow?.total ?? "0");
    const remaining = totalAuthorized - totalDrawn;

    res.json({ totalBudgeted, approvedCOTotal, totalAuthorized, totalDrawn, remaining });
  }
);

// PATCH /api/vendor-payment-requests/:id/mark-paid
router.patch(
  "/:id/mark-paid",
  authenticateToken,
  requireRole("pm", "ops", "owner"),
  async (req, res) => {
    const user = req.user!;
    const id = parseInt(req.params.id);
    if (isNaN(id)) { res.status(400).json({ error: "Invalid id" }); return; }

    const [vpr] = await db
      .select()
      .from(vendorPaymentRequestsTable)
      .where(eq(vendorPaymentRequestsTable.id, id))
      .limit(1);

    if (!vpr) { res.status(404).json({ error: "Vendor payment request not found" }); return; }
    if (!vpr.drawRequestId) { res.status(400).json({ error: "No associated draw request to mark as paid" }); return; }

    // Mark the associated draw request as paid
    await db
      .update(drawRequestsTable)
      .set({ status: "paid" })
      .where(eq(drawRequestsTable.id, vpr.drawRequestId));

    await db.insert(auditLogTable).values({
      userId: user.id,
      action: "vendor_payment_marked_paid",
      recordType: "vendor_payment_request",
      recordId: id,
    });

    res.json({ success: true });
  }
);

export default router;
