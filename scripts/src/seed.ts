import bcrypt from "bcryptjs";
import { db, pool } from "@workspace/db";
import {
  usersTable,
  jobsTable,
  jobAssignmentsTable,
  lineItemsTable,
  invitesTable,
  changeOrdersTable,
  drawRequestsTable,
  drawRequestLineItemsTable,
  auditLogTable,
} from "@workspace/db/schema";

async function seed() {
  console.log("🌱 Seeding database...");

  console.log("Wiping existing data...");
  await db.delete(auditLogTable);
  await db.delete(drawRequestLineItemsTable);
  await db.delete(drawRequestsTable);
  await db.delete(changeOrdersTable);
  await db.delete(lineItemsTable);
  await db.delete(jobAssignmentsTable);
  await db.delete(invitesTable);
  await db.delete(jobsTable);
  await db.delete(usersTable);

  console.log("Creating users...");
  const password = await bcrypt.hash("password123", 10);

  const [ethan] = await db
    .insert(usersTable)
    .values({
      name: "Ethan",
      email: "ethan@neumann.com",
      username: "ethan",
      passwordHash: password,
      role: "owner",
      firstPaymentPending: false,
    })
    .returning();

  const [judson] = await db
    .insert(usersTable)
    .values({
      name: "Judson",
      email: "judson@neumann.com",
      username: "judson",
      passwordHash: password,
      role: "pm",
      firstPaymentPending: false,
    })
    .returning();

  const [napoleon] = await db
    .insert(usersTable)
    .values({
      name: "Napoleon",
      email: "napoleon@neumann.com",
      username: "napoleon",
      passwordHash: password,
      role: "ops",
      firstPaymentPending: false,
    })
    .returning();

  const [marcus] = await db
    .insert(usersTable)
    .values({
      name: "Marcus Johnson",
      companyName: "Marcus Construction",
      email: "marcus@example.com",
      username: "marcus",
      passwordHash: password,
      role: "contractor",
      firstPaymentPending: true,
    })
    .returning();

  const [derek] = await db
    .insert(usersTable)
    .values({
      name: "Derek Williams",
      companyName: "Williams Remodeling",
      email: "derek@example.com",
      username: "derek",
      passwordHash: password,
      role: "contractor",
      firstPaymentPending: false,
    })
    .returning();

  console.log(`Created users: ${[ethan, judson, napoleon, marcus, derek].map((u) => u.email).join(", ")}`);

  console.log("Creating jobs...");
  const [job1] = await db
    .insert(jobsTable)
    .values({
      address: "412 Birchwood Lane, Raleigh NC",
      status: "active",
      createdByUserId: judson.id,
    })
    .returning();

  const [job2] = await db
    .insert(jobsTable)
    .values({
      address: "87 Maple Ridge Drive, Durham NC",
      status: "active",
      createdByUserId: judson.id,
    })
    .returning();

  console.log(`Created jobs: ${job1.address}, ${job2.address}`);

  console.log("Creating job assignments...");
  await db.insert(jobAssignmentsTable).values([
    { jobId: job1.id, userId: marcus.id },
    { jobId: job1.id, userId: derek.id },
    { jobId: job2.id, userId: marcus.id },
    { jobId: job2.id, userId: derek.id },
  ]);

  console.log("Creating line items for 412 Birchwood Lane...");
  await db.insert(lineItemsTable).values([
    {
      jobId: job1.id,
      trade: "Demo",
      description: "Full interior demo",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "2500",
      totalBudgeted: "2500",
      assignedToUserId: marcus.id,
    },
    {
      jobId: job1.id,
      trade: "Framing",
      description: "Interior wall framing",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "4800",
      totalBudgeted: "4800",
      assignedToUserId: marcus.id,
    },
    {
      jobId: job1.id,
      trade: "Electrical",
      description: "Rough and finish electrical",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "6200",
      totalBudgeted: "6200",
      assignedToUserId: derek.id,
    },
    {
      jobId: job1.id,
      trade: "Plumbing",
      description: "Rough and finish plumbing",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "5400",
      totalBudgeted: "5400",
      assignedToUserId: derek.id,
    },
    {
      jobId: job1.id,
      trade: "HVAC",
      description: "Full HVAC install",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "7800",
      totalBudgeted: "7800",
      placeholderName: "TBD",
    },
    {
      jobId: job1.id,
      trade: "Tile",
      description: "Master bath tile",
      quantity: "120",
      unit: "sqft",
      pricePerUnit: "12",
      totalBudgeted: "1440",
      assignedToUserId: marcus.id,
    },
    {
      jobId: job1.id,
      trade: "Cabinets",
      description: "Kitchen cabinet install",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "3200",
      totalBudgeted: "3200",
      assignedToUserId: marcus.id,
    },
    {
      jobId: job1.id,
      trade: "Flooring",
      description: "LVP throughout",
      quantity: "800",
      unit: "sqft",
      pricePerUnit: "4.50",
      totalBudgeted: "3600",
      placeholderName: "TBD",
    },
  ]);

  console.log("Creating line items for 87 Maple Ridge Drive...");
  await db.insert(lineItemsTable).values([
    {
      jobId: job2.id,
      trade: "Demo",
      description: "Full interior demo",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "2000",
      totalBudgeted: "2000",
      assignedToUserId: derek.id,
    },
    {
      jobId: job2.id,
      trade: "Framing",
      description: "Interior wall framing",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "3600",
      totalBudgeted: "3600",
      assignedToUserId: derek.id,
    },
    {
      jobId: job2.id,
      trade: "Electrical",
      description: "Rough and finish electrical",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "5800",
      totalBudgeted: "5800",
      assignedToUserId: marcus.id,
    },
    {
      jobId: job2.id,
      trade: "Plumbing",
      description: "Rough and finish plumbing",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "4900",
      totalBudgeted: "4900",
      assignedToUserId: marcus.id,
    },
    {
      jobId: job2.id,
      trade: "Roofing",
      description: "Full roof replacement",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "9200",
      totalBudgeted: "9200",
      placeholderName: "TBD",
    },
    {
      jobId: job2.id,
      trade: "Drywall",
      description: "Hang and finish drywall",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "3800",
      totalBudgeted: "3800",
      assignedToUserId: derek.id,
    },
    {
      jobId: job2.id,
      trade: "Paint",
      description: "Interior paint full house",
      quantity: "1",
      unit: "lot",
      pricePerUnit: "4200",
      totalBudgeted: "4200",
      assignedToUserId: derek.id,
    },
    {
      jobId: job2.id,
      trade: "Flooring",
      description: "LVP throughout",
      quantity: "650",
      unit: "sqft",
      pricePerUnit: "4.50",
      totalBudgeted: "2925",
      placeholderName: "TBD",
    },
  ]);

  console.log("✅ Seed complete!");
  console.log(`  Users: ethan@neumann.com (owner), judson@neumann.com (pm), napoleon@neumann.com (ops), marcus@example.com (contractor), derek@example.com (contractor)`);
  console.log(`  All passwords: password123`);
  console.log(`  Jobs: ${job1.address} (id: ${job1.id}), ${job2.address} (id: ${job2.id})`);
  console.log(`  Line items: 8 for Birchwood, 8 for Maple Ridge`);
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(() => pool.end());
