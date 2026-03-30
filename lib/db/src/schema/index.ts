import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  numeric,
  timestamp,
  date,
  pgEnum,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const roleEnum = pgEnum("role", ["contractor", "pm", "ops", "owner"]);
export const jobStatusEnum = pgEnum("job_status", ["active", "complete", "under_contract", "under_renovation", "listed", "closed", "archived"]);
export const changeOrderStatusEnum = pgEnum("change_order_status", ["pending", "approved", "rejected"]);
export const drawRequestStatusEnum = pgEnum("draw_request_status", ["pending", "approved", "rejected", "paid"]);
export const missingLineItemRequestStatusEnum = pgEnum("missing_line_item_request_status", ["pending", "approved", "rejected"]);
export const vendorPaymentRequestStatusEnum = pgEnum("vendor_payment_request_status", ["pending", "approved", "rejected"]);
export const contractorRequestStatusEnum = pgEnum("contractor_request_status", ["pending", "approved", "rejected"]);

export const usersTable = pgTable("users", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  companyName: text("company_name"),
  email: text("email").unique(),
  phone: text("phone"),
  username: text("username").unique(),
  passwordHash: text("password_hash").notNull(),
  role: roleEnum("role").notNull().default("contractor"),
  firstPaymentPending: boolean("first_payment_pending").notNull().default(true),
  tradeSpecialty: text("trade_specialty"),
  languagePreference: text("language_preference").notNull().default("en"),
  achNameOnAccount: text("ach_name_on_account"),
  achRouting: text("ach_routing"),
  achAccount: text("ach_account"),
  achAccountType: text("ach_account_type"),
  legalName: text("legal_name"),
  taxIdType: text("tax_id_type"),
  taxId: text("tax_id"),
  w9AddressLine1: text("w9_address_line1"),
  w9AddressLine2: text("w9_address_line2"),
  w9City: text("w9_city"),
  w9State: text("w9_state"),
  w9Zip: text("w9_zip"),
  passwordResetToken: text("password_reset_token"),
  passwordResetExpiry: timestamp("password_reset_expiry"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const invitesTable = pgTable("invites", {
  id: serial("id").primaryKey(),
  token: text("token").notNull().unique(),
  jobId: integer("job_id").references(() => jobsTable.id),
  lineItemId: integer("line_item_id"),
  createdByUserId: integer("created_by_user_id").notNull().references(() => usersTable.id),
  used: boolean("used").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const jobsTable = pgTable("jobs", {
  id: serial("id").primaryKey(),
  address: text("address").notNull(),
  status: jobStatusEnum("status").notNull().default("active"),
  createdByUserId: integer("created_by_user_id").notNull().references(() => usersTable.id),
  sowSubmittedAt: timestamp("sow_submitted_at"),
  sowSubmittedBy: integer("sow_submitted_by").references(() => usersTable.id),
  sqft: integer("sqft"),
  renovationType: text("renovation_type"),
  constructionMaterialsActuals: numeric("construction_materials_actuals").default("0"),
  designMaterialsActuals: numeric("design_materials_actuals").default("0"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const jobAssignmentsTable = pgTable("job_assignments", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").notNull().references(() => jobsTable.id),
  userId: integer("user_id").notNull().references(() => usersTable.id),
});

export const lineItemsTable = pgTable("line_items", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").notNull().references(() => jobsTable.id),
  parentLineItemId: integer("parent_line_item_id").references(() => lineItemsTable.id),
  isGroup: boolean("is_group").notNull().default(false),
  trade: text("trade").notNull(),
  name: text("name"),
  description: text("description").notNull(),
  laborDescription: text("labor_description"),
  constructionMaterialsDescription: text("construction_materials_description"),
  designMaterialsDescription: text("design_materials_description"),
  quantity: numeric("quantity").notNull(),
  unit: text("unit").notNull(),
  pricePerUnit: numeric("price_per_unit").notNull(),
  totalBudgeted: numeric("total_budgeted").notNull(),
  materialsQuantity: numeric("materials_quantity"),
  materialsUnit: text("materials_unit"),
  materialsCostPerUnit: numeric("materials_cost_per_unit"),
  materialsTotal: numeric("materials_total"),
  constructionMaterialsPurchaserType: text("construction_materials_purchaser_type").notNull().default("neumann_homes"),
  constructionMaterialsPurchasedBy: integer("construction_materials_purchased_by").references(() => usersTable.id),
  designMaterialsQuantity: numeric("design_materials_quantity"),
  designMaterialsUnit: text("design_materials_unit"),
  designMaterialsCostPerUnit: numeric("design_materials_cost_per_unit"),
  designMaterialsTotal: numeric("design_materials_total"),
  designMaterialsPurchaserType: text("design_materials_purchaser_type").notNull().default("neumann_homes"),
  designMaterialsPurchasedBy: integer("design_materials_purchased_by").references(() => usersTable.id),
  assignedToUserId: integer("assigned_to_user_id").references(() => usersTable.id),
  laborAssignedToUserId: integer("labor_assigned_to_user_id").references(() => usersTable.id),
  placeholderName: text("placeholder_name"),
  displayOrder: integer("display_order").notNull().default(0),
  wasMissingFromSow: boolean("was_missing_from_sow").notNull().default(false),
  originalQuotedAmount: numeric("original_quoted_amount"),
  postSowAddition: boolean("post_sow_addition").notNull().default(false),
  postSowReason: text("post_sow_reason"),
  addedByUserId: integer("added_by_user_id").references(() => usersTable.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const changeOrdersTable = pgTable("change_orders", {
  id: serial("id").primaryKey(),
  lineItemId: integer("line_item_id").references(() => lineItemsTable.id),
  jobId: integer("job_id").notNull().references(() => jobsTable.id),
  requestedByUserId: integer("requested_by_user_id").notNull().references(() => usersTable.id),
  amountRequested: numeric("amount_requested").notNull(),
  trade: text("trade").notNull(),
  description: text("description").notNull(),
  status: changeOrderStatusEnum("status").notNull().default("pending"),
  asanaTaskId: text("asana_task_id"),
  pmExplanation: text("pm_explanation"),
  rootCauseCategory: text("root_cause_category"),
  adminInitiated: boolean("admin_initiated").notNull().default(false),
  adminInitiatedBy: integer("admin_initiated_by").references(() => usersTable.id),
  adminReason: text("admin_reason"),
  costType: text("cost_type").notNull().default("general"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const drawRequestsTable = pgTable("draw_requests", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").notNull().references(() => jobsTable.id),
  submittedByUserId: integer("submitted_by_user_id").notNull().references(() => usersTable.id),
  status: drawRequestStatusEnum("status").notNull().default("pending"),
  workCompletedDescription: text("work_completed_description").notNull(),
  totalAmount: numeric("total_amount").notNull(),
  asanaTaskId: text("asana_task_id"),
  firstPaymentAchAttached: boolean("first_payment_ach_attached").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const drawRequestLineItemsTable = pgTable("draw_request_line_items", {
  id: serial("id").primaryKey(),
  drawRequestId: integer("draw_request_id").notNull().references(() => drawRequestsTable.id),
  lineItemId: integer("line_item_id").notNull().references(() => lineItemsTable.id),
  percentRequested: numeric("percent_requested").notNull(),
  dollarAmount: numeric("dollar_amount").notNull(),
  approvedAmount: numeric("approved_amount"),
  approvalStatus: text("approval_status").notNull().default("pending"),
  approvalReason: text("approval_reason"),
  contractorStartDate: date("contractor_start_date"),
  contractorEndDate: date("contractor_end_date"),
  verifiedStartDate: date("verified_start_date"),
  verifiedEndDate: date("verified_end_date"),
  datesVerifiedBy: integer("dates_verified_by").references(() => usersTable.id),
  datesVerifiedAt: timestamp("dates_verified_at"),
});

export const missingLineItemRequestsTable = pgTable("missing_line_item_requests", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").notNull().references(() => jobsTable.id),
  requestedByUserId: integer("requested_by_user_id").notNull().references(() => usersTable.id),
  trade: text("trade").notNull(),
  description: text("description").notNull(),
  quotedAmount: numeric("quoted_amount").notNull(),
  pmAdjustedAmount: numeric("pm_adjusted_amount"),
  status: missingLineItemRequestStatusEnum("status").notNull().default("pending"),
  reason: text("reason"),
  resolvedLineItemId: integer("resolved_line_item_id").references(() => lineItemsTable.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const contractorRequestsTable = pgTable("contractor_requests", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").notNull().references(() => jobsTable.id),
  submittedByUserId: integer("submitted_by_user_id").notNull().references(() => usersTable.id),
  lineItemId: integer("line_item_id").references(() => lineItemsTable.id),
  trade: text("trade"),
  description: text("description").notNull(),
  amountRequested: numeric("amount_requested").notNull(),
  status: contractorRequestStatusEnum("status").notNull().default("pending"),
  classifiedAs: text("classified_as"),
  classifiedByUserId: integer("classified_by_user_id").references(() => usersTable.id),
  rejectionReason: text("rejection_reason"),
  contractorReason: text("contractor_reason"),
  costType: text("cost_type").notNull().default("general"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const tradesTable = pgTable("trades", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  active: boolean("active").notNull().default(true),
  createdByUserId: integer("created_by_user_id").references(() => usersTable.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const renovationTypesTable = pgTable("renovation_types", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  active: boolean("active").notNull().default(true),
  createdByUserId: integer("created_by_user_id").references(() => usersTable.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const contractorSpecialtiesTable = pgTable("contractor_specialties", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const jobStatusesTable = pgTable("job_statuses", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  label: text("label").notNull(),
  active: boolean("active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const oneTimeVendorsTable = pgTable("one_time_vendors", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  companyName: text("company_name"),
  email: text("email").notNull().unique(),
  phone: text("phone"),
  w9Path: text("w9_path"),
  achRouting: text("ach_routing").notNull(),
  achAccount: text("ach_account").notNull(),
  achAccountType: text("ach_account_type").notNull(),
  migrated: boolean("migrated").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const priceComparisonEnum = pgEnum("price_comparison", ["match", "over", "under", "missing"]);

export const vendorPaymentRequestsTable = pgTable("vendor_payment_requests", {
  id: serial("id").primaryKey(),
  vendorId: integer("vendor_id").references(() => oneTimeVendorsTable.id),
  submittedByUserId: integer("submitted_by_user_id").references(() => usersTable.id),
  jobId: integer("job_id").references(() => jobsTable.id),
  jobAddress: text("job_address"),
  lineItemId: integer("line_item_id").references(() => lineItemsTable.id),
  drawRequestId: integer("draw_request_id").references(() => drawRequestsTable.id),
  description: text("description").notNull(),
  amountRequested: numeric("amount_requested").notNull(),
  invoicePath: text("invoice_path"),
  status: vendorPaymentRequestStatusEnum("status").notNull().default("pending"),
  approvedByUserId: integer("approved_by_user_id").references(() => usersTable.id),
  rejectionReason: text("rejection_reason"),
  createdNewLineItem: boolean("created_new_line_item").notNull().default(false),
  priceComparison: priceComparisonEnum("price_comparison"),
  workStartDate: date("work_start_date"),
  workEndDate: date("work_end_date"),
  splitCount: integer("split_count"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const sowTemplatesTable = pgTable("sow_templates", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  createdByUserId: integer("created_by_user_id").notNull().references(() => usersTable.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const sowTemplateLineItemsTable = pgTable("sow_template_line_items", {
  id: serial("id").primaryKey(),
  templateId: integer("template_id").notNull().references(() => sowTemplatesTable.id, { onDelete: "cascade" }),
  parentId: integer("parent_id").references((): AnyPgColumn => sowTemplateLineItemsTable.id, { onDelete: "cascade" }),
  isParent: boolean("is_parent").notNull().default(false),
  trade: text("trade").notNull(),
  description: text("description").notNull().default(""),
  laborDescription: text("labor_description"),
  quantity: numeric("quantity"),
  unit: text("unit"),
  pricePerUnit: numeric("price_per_unit"),
  materialsQuantity: numeric("materials_quantity"),
  materialsUnit: text("materials_unit"),
  materialsCostPerUnit: numeric("materials_cost_per_unit"),
  constructionMaterialsPurchaserType: text("construction_materials_purchaser_type").notNull().default("neumann_homes"),
  constructionMaterialsDescription: text("construction_materials_description"),
  designMaterialsQuantity: numeric("design_materials_quantity"),
  designMaterialsUnit: text("design_materials_unit"),
  designMaterialsCostPerUnit: numeric("design_materials_cost_per_unit"),
  designMaterialsPurchaserType: text("design_materials_purchaser_type").notNull().default("neumann_homes"),
  designMaterialsDescription: text("design_materials_description"),
  placeholderName: text("placeholder_name"),
  displayOrder: integer("display_order").notNull().default(0),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const materialsSpendingTable = pgTable("materials_spending", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").notNull().references(() => jobsTable.id),
  amount: numeric("amount").notNull(),
  note: text("note"),
  enteredByUserId: integer("entered_by_user_id").notNull().references(() => usersTable.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const templateCostAccuracyLogTable = pgTable("template_cost_accuracy_log", {
  id: serial("id").primaryKey(),
  templateId: integer("template_id").notNull().references(() => sowTemplatesTable.id),
  templateLineItemId: integer("template_line_item_id").notNull().references(() => sowTemplateLineItemsTable.id),
  jobId: integer("job_id").notNull().references(() => jobsTable.id),
  lineItemId: integer("line_item_id").notNull().references(() => lineItemsTable.id),
  templateUnitCost: numeric("template_unit_cost").notNull(),
  actualUnitCost: numeric("actual_unit_cost").notNull(),
  varianceAmount: numeric("variance_amount").notNull(),
  variancePercent: numeric("variance_percent").notNull(),
  flagged: boolean("flagged").notNull().default(false),
  reviewed: boolean("reviewed").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const auditLogTable = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => usersTable.id),
  action: text("action").notNull(),
  recordType: text("record_type").notNull(),
  recordId: integer("record_id"),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
});

export const jobMilestoneDatesTable = pgTable("job_milestone_dates", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").notNull().references(() => jobsTable.id),
  stage: text("stage").notNull(),
  dateRecorded: date("date_recorded").notNull(),
  recordedByUserId: integer("recorded_by_user_id").references(() => usersTable.id),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const jobCostPerSqftTable = pgTable("job_cost_per_sqft", {
  id: serial("id").primaryKey(),
  jobId: integer("job_id").notNull().references(() => jobsTable.id),
  sqft: integer("sqft").notNull(),
  renovationType: text("renovation_type"),
  totalLaborCost: numeric("total_labor_cost"),
  totalConstructionMaterials: numeric("total_construction_materials"),
  totalDesignMaterials: numeric("total_design_materials"),
  trueTotalCost: numeric("true_total_cost"),
  laborCostPerSqft: numeric("labor_cost_per_sqft"),
  constructionMaterialsPerSqft: numeric("construction_materials_per_sqft"),
  designMaterialsPerSqft: numeric("design_materials_per_sqft"),
  trueTotalCostPerSqft: numeric("true_total_cost_per_sqft"),
  calculatedAt: timestamp("calculated_at").notNull().defaultNow(),
});

export const insertUserSchema = createInsertSchema(usersTable).omit({ id: true, createdAt: true });
export const insertJobSchema = createInsertSchema(jobsTable).omit({ id: true, createdAt: true });
export const insertLineItemSchema = createInsertSchema(lineItemsTable).omit({ id: true, createdAt: true });
export const insertDrawRequestSchema = createInsertSchema(drawRequestsTable).omit({ id: true, createdAt: true });
export const insertChangeOrderSchema = createInsertSchema(changeOrdersTable).omit({ id: true, createdAt: true });

export type User = typeof usersTable.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Job = typeof jobsTable.$inferSelect;
export type InsertJob = z.infer<typeof insertJobSchema>;
export type LineItem = typeof lineItemsTable.$inferSelect;
export type DrawRequest = typeof drawRequestsTable.$inferSelect;
export type ChangeOrder = typeof changeOrdersTable.$inferSelect;
export type MissingLineItemRequest = typeof missingLineItemRequestsTable.$inferSelect;
export type AuditLog = typeof auditLogTable.$inferSelect;
export type OneTimeVendor = typeof oneTimeVendorsTable.$inferSelect;
export type VendorPaymentRequest = typeof vendorPaymentRequestsTable.$inferSelect;
export type SowTemplate = typeof sowTemplatesTable.$inferSelect;
export type SowTemplateLineItem = typeof sowTemplateLineItemsTable.$inferSelect;
export type TemplateCostAccuracyLog = typeof templateCostAccuracyLogTable.$inferSelect;
export type MaterialsSpending = typeof materialsSpendingTable.$inferSelect;
export type JobMilestoneDate = typeof jobMilestoneDatesTable.$inferSelect;
export type JobCostPerSqft = typeof jobCostPerSqftTable.$inferSelect;
export type Trade = typeof tradesTable.$inferSelect;
