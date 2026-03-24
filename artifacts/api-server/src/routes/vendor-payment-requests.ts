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
} from "@workspace/db/schema";
import { eq, and, sql, desc } from "drizzle-orm";
import { authenticateToken, requireRole } from "../middlewares/auth.js";
import crypto from "node:crypto";

const router: IRouter = Router();
const upload = multer({ storage: multer.memoryStorage() });
const guestRequestTokens = new Map<string, { jobId: number; createdAt: number }>();

// Stubs for file upload — replace with real Google Drive integration later
function uploadW9ToGoogleDrive(file: Express.Multer.File): string {
  // TODO: Integrate with Google Drive API to upload W9 file
  console.log(`[TODO] Upload W9 to Google Drive: ${file.originalname} (${file.size} bytes)`);
  return `TODO:google-drive:w9:${Date.now()}-${file.originalname}`;
}

function uploadInvoiceToGoogleDrive(file: Express.Multer.File): string {
  // TODO: Integrate with Google Drive API to upload invoice file
  console.log(`[TODO] Upload invoice to Google Drive: ${file.originalname} (${file.size} bytes)`);
  return `TODO:google-drive:invoice:${Date.now()}-${file.originalname}`;
}

// ─── PUBLIC ROUTES ───────────────────────────────────────────────────────────

// POST /api/vendor-payment-requests — public submission
router.post(
  "/",
  upload.fields([
    { name: "invoice", maxCount: 1 },
    { name: "w9", maxCount: 1 },
  ]),
  async (req, res) => {
    const {
      email,
      name,
      company_name,
      phone,
      job_id,
      description,
      amount_requested,
      ach_routing,
      ach_account,
      ach_account_type,
    } = req.body;

    const files = req.files as Record<string, Express.Multer.File[]> | undefined;
    const invoiceFile = files?.invoice?.[0];
    const w9File = files?.w9?.[0];

    if (!email || !name || !job_id || !description || !amount_requested) {
      res.status(400).json({ error: "email, name, job_id, description, and amount_requested are required" });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();

    if (description.trim().length < 20) {
      res.status(400).json({ error: "Description must be at least 20 characters" });
      return;
    }

    const amount = parseFloat(String(amount_requested));
    if (isNaN(amount) || amount <= 0) {
      res.status(400).json({ error: "amount_requested must be a positive number" });
      return;
    }

    const parsedJobId = parseInt(String(job_id));
    if (isNaN(parsedJobId)) {
      res.status(400).json({ error: "Invalid job_id" });
      return;
    }

    const [job] = await db
      .select({ id: jobsTable.id })
      .from(jobsTable)
      .where(and(eq(jobsTable.id, parsedJobId), eq(jobsTable.status, "active")))
      .limit(1);

    if (!job) {
      res.status(404).json({ error: "Job not found or not active" });
      return;
    }

    // Look up vendor by email
    const [existingVendor] = await db
      .select()
      .from(oneTimeVendorsTable)
      .where(eq(oneTimeVendorsTable.email, normalizedEmail))
      .limit(1);

    let vendorId: number;

    if (existingVendor) {
      vendorId = existingVendor.id;
    } else {
      // New vendor — require ACH and W9
      if (!ach_routing || !ach_account || !ach_account_type) {
        res.status(400).json({
          error: "New vendors must provide ach_routing, ach_account, and ach_account_type",
        });
        return;
      }
      if (!w9File) {
        res.status(400).json({ error: "New vendors must upload a W9 document" });
        return;
      }
      if (!phone) {
        res.status(400).json({ error: "phone is required for new vendors" });
        return;
      }

      const w9Path = uploadW9ToGoogleDrive(w9File);

      const [newVendor] = await db
        .insert(oneTimeVendorsTable)
        .values({
          name: name.trim(),
          companyName: company_name?.trim() || null,
          email: normalizedEmail,
          phone: phone.trim(),
          w9Path,
          achRouting: ach_routing.trim(),
          achAccount: ach_account.trim(),
          achAccountType: ach_account_type.trim(),
        })
        .returning();

      vendorId = newVendor.id;
    }

    const invoicePath = invoiceFile ? uploadInvoiceToGoogleDrive(invoiceFile) : null;

    const [vpr] = await db
      .insert(vendorPaymentRequestsTable)
      .values({
        vendorId,
        jobId: parsedJobId,
        lineItemId: null,
        description: description.trim(),
        amountRequested: amount.toFixed(2),
        invoicePath,
        status: "pending",
        createdNewLineItem: false,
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
      vendorName: oneTimeVendorsTable.name,
      vendorCompany: oneTimeVendorsTable.companyName,
      vendorEmail: oneTimeVendorsTable.email,
      vendorPhone: oneTimeVendorsTable.phone,
      jobId: vendorPaymentRequestsTable.jobId,
      jobAddress: jobsTable.address,
      description: vendorPaymentRequestsTable.description,
      amountRequested: vendorPaymentRequestsTable.amountRequested,
      invoicePath: vendorPaymentRequestsTable.invoicePath,
      status: vendorPaymentRequestsTable.status,
      rejectionReason: vendorPaymentRequestsTable.rejectionReason,
      lineItemId: vendorPaymentRequestsTable.lineItemId,
      createdNewLineItem: vendorPaymentRequestsTable.createdNewLineItem,
      createdAt: vendorPaymentRequestsTable.createdAt,
      approvedByUserId: vendorPaymentRequestsTable.approvedByUserId,
    })
    .from(vendorPaymentRequestsTable)
    .innerJoin(oneTimeVendorsTable, eq(oneTimeVendorsTable.id, vendorPaymentRequestsTable.vendorId))
    .innerJoin(jobsTable, eq(jobsTable.id, vendorPaymentRequestsTable.jobId))
    .orderBy(desc(vendorPaymentRequestsTable.createdAt));

  const filtered =
    status === "all" ? rows : rows.filter((r) => r.status === status);

  res.json(filtered);
});

// GET /api/vendor-payment-requests/vendors/list — must be before /:id to avoid shadowing
router.get("/vendors/list", authenticateToken, requireRole("pm", "ops", "owner"), async (req, res) => {
  const vendors = await db
    .select({
      id: oneTimeVendorsTable.id,
      name: oneTimeVendorsTable.name,
      companyName: oneTimeVendorsTable.companyName,
      email: oneTimeVendorsTable.email,
      phone: oneTimeVendorsTable.phone,
      createdAt: oneTimeVendorsTable.createdAt,
      requestCount: sql<number>`count(${vendorPaymentRequestsTable.id})::int`,
      totalApproved: sql<number>`coalesce(sum(case when ${vendorPaymentRequestsTable.status} = 'approved' then ${vendorPaymentRequestsTable.amountRequested}::numeric else 0 end), 0)::float`,
    })
    .from(oneTimeVendorsTable)
    .leftJoin(vendorPaymentRequestsTable, eq(vendorPaymentRequestsTable.vendorId, oneTimeVendorsTable.id))
    .groupBy(
      oneTimeVendorsTable.id,
      oneTimeVendorsTable.name,
      oneTimeVendorsTable.companyName,
      oneTimeVendorsTable.email,
      oneTimeVendorsTable.phone,
      oneTimeVendorsTable.createdAt
    )
    .orderBy(desc(oneTimeVendorsTable.createdAt));

  res.json(vendors);
});

// POST /api/vendor-payment-requests/guest-link — create a shareable guest request link
// jobId is optional — if provided the link pre-selects that job on the guest form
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
  res.json({ link: `${baseUrl}/vendor-pay?token=${token}${jobParam}`, token });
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
      vendorId: vendorPaymentRequestsTable.vendorId,
      vendorName: oneTimeVendorsTable.name,
      vendorCompany: oneTimeVendorsTable.companyName,
      vendorEmail: oneTimeVendorsTable.email,
      vendorPhone: oneTimeVendorsTable.phone,
      vendorAchRouting: oneTimeVendorsTable.achRouting,
      vendorAchAccount: oneTimeVendorsTable.achAccount,
      vendorAchAccountType: oneTimeVendorsTable.achAccountType,
      vendorW9Path: oneTimeVendorsTable.w9Path,
      jobId: vendorPaymentRequestsTable.jobId,
      jobAddress: jobsTable.address,
      description: vendorPaymentRequestsTable.description,
      amountRequested: vendorPaymentRequestsTable.amountRequested,
      invoicePath: vendorPaymentRequestsTable.invoicePath,
      status: vendorPaymentRequestsTable.status,
      rejectionReason: vendorPaymentRequestsTable.rejectionReason,
      lineItemId: vendorPaymentRequestsTable.lineItemId,
      createdNewLineItem: vendorPaymentRequestsTable.createdNewLineItem,
      approvedByUserId: vendorPaymentRequestsTable.approvedByUserId,
      createdAt: vendorPaymentRequestsTable.createdAt,
    })
    .from(vendorPaymentRequestsTable)
    .innerJoin(oneTimeVendorsTable, eq(oneTimeVendorsTable.id, vendorPaymentRequestsTable.vendorId))
    .innerJoin(jobsTable, eq(jobsTable.id, vendorPaymentRequestsTable.jobId))
    .where(eq(vendorPaymentRequestsTable.id, id))
    .limit(1);

  if (!row) {
    res.status(404).json({ error: "Vendor payment request not found" });
    return;
  }

  res.json(row);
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

    const { line_item_id, new_line_item } = req.body;

    if (!line_item_id && !new_line_item) {
      res.status(400).json({
        error: "You must assign this payment to a budget line item before approving",
      });
      return;
    }

    let resolvedLineItemId: number;
    let createdNewLineItem = false;

    if (line_item_id) {
      const parsedLi = parseInt(String(line_item_id));
      if (isNaN(parsedLi)) {
        res.status(400).json({ error: "Invalid line_item_id" });
        return;
      }

      const [li] = await db
        .select()
        .from(lineItemsTable)
        .where(and(eq(lineItemsTable.id, parsedLi), eq(lineItemsTable.jobId, vpr.jobId)))
        .limit(1);

      if (!li) {
        res.status(400).json({ error: "Line item not found or does not belong to this job" });
        return;
      }

      resolvedLineItemId = parsedLi;
      createdNewLineItem = false;
    } else {
      // Create new post-SOW line item
      const { trade, description, quantity, unit, price_per_unit, parent_line_item_id } = new_line_item;

      if (!trade || !description || quantity == null || !unit || price_per_unit == null) {
        res.status(400).json({
          error: "new_line_item requires trade, description, quantity, unit, and price_per_unit",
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

      const [newLi] = await db
        .insert(lineItemsTable)
        .values({
          jobId: vpr.jobId,
          parentLineItemId: parent_line_item_id ? parseInt(String(parent_line_item_id)) : null,
          trade: trade.trim(),
          description: description.trim(),
          quantity: qty.toString(),
          unit: unit.trim(),
          pricePerUnit: ppu.toFixed(2),
          totalBudgeted: total,
          wasMissingFromSow: true,
          postSowAddition: true,
          postSowReason: "Created from vendor payment request",
          addedByUserId: user.id,
        })
        .returning();

      resolvedLineItemId = newLi.id;
      createdNewLineItem = true;
    }

    // Create a synthetic draw request so budget tracker reflects the payment
    const [dr] = await db
      .insert(drawRequestsTable)
      .values({
        jobId: vpr.jobId,
        submittedByUserId: user.id,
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
    });

    // Update the vendor payment request
    await db
      .update(vendorPaymentRequestsTable)
      .set({
        status: "approved",
        approvedByUserId: user.id,
        lineItemId: resolvedLineItemId,
        createdNewLineItem,
      })
      .where(eq(vendorPaymentRequestsTable.id, id));

    await db.insert(auditLogTable).values({
      userId: user.id,
      action: "vendor_payment_request_approved",
      recordType: "vendor_payment_request",
      recordId: id,
    });

    res.json({ success: true });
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

export default router;
