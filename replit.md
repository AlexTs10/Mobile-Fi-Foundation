# Workspace

## Overview

NeumannDraw — a mobile-first construction payment management web application. Phases 1–15 are complete.

Phase 15 adds: split payment approval flow for vendor payment requests. PMs can split a single vendor payment into multiple budget line items (each with its own description and amount). The modal guides them through: (1) enter item breakdown with running allocation bar, (2) assign each item to a trade/line item (supports new trade group creation), (3) confirm summary table and submit. Split requests show a purple "Split ×N" badge. The `splitCount` field is stored on the vendor_payment_requests table.

Phase 14 adds: timeline tracking (stage milestone dates on job status transitions), root cause categorization on change order approvals, cost-per-sqft analytics, sqft + renovation type fields on jobs, and contractor date entry (start/end per draw request line item) with PM date verification on approval. Three new Analytics tabs: Timeline, Root Cause, and Cost/sqft with CSV export.

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild
- **Auth**: JWT (jsonwebtoken), bcryptjs, stored in localStorage as `neumann_token`
- **Frontend**: React + Vite, wouter routing, Tailwind CSS, framer-motion, papaparse
- **File uploads**: multer (server-side), papaparse (client-side CSV parsing)

## Structure

```text
artifacts-monorepo/
├── artifacts/
│   ├── api-server/         # Express API server
│   └── neumann-draw/       # React frontend (mobile-first)
├── lib/
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/
│   └── src/seed.ts         # Database seed script
```

## Database Schema

All tables in `lib/db/src/schema/index.ts`:

- **users** — id, name, company_name, email, phone, username, password_hash, role (contractor|pm|ops|owner), first_payment_pending, ach_routing, ach_account, ach_account_type, created_at
- **invites** — id, token (UUID), job_id, line_item_id, created_by_user_id, used, created_at
- **jobs** — id, address, status (active|complete|under_contract), created_by_user_id, created_at
- **job_assignments** — id, job_id, user_id
- **line_items** — id, job_id, trade, description, quantity, unit, price_per_unit, total_budgeted, assigned_to_user_id, placeholder_name, created_at
- **change_orders** — id, line_item_id, job_id, requested_by_user_id, amount_requested, trade, description, status (pending|approved|rejected), asana_task_id, pm_explanation, created_at
- **draw_requests** — id, job_id, submitted_by_user_id, status (pending|approved|rejected|paid), work_completed_description, total_amount, asana_task_id, first_payment_ach_attached, created_at
- **draw_request_line_items** — id, draw_request_id, line_item_id, percent_requested, dollar_amount
- **audit_log** — id, user_id, action, record_type, record_id, timestamp
- **one_time_vendors** — id, name, company_name, email (unique), phone, w9_path, ach_routing, ach_account, ach_account_type, created_at
- **vendor_payment_requests** — id, vendor_id, job_id, line_item_id (nullable), description, amount_requested, invoice_path, status (pending|approved|rejected), approved_by_user_id, rejection_reason, created_new_line_item, created_at

## Auth System

- JWT tokens, 7-day expiry
- Token stored in localStorage as `neumann_token`
- `Authorization: Bearer <token>` header for all protected routes
- `authenticateToken` middleware in `artifacts/api-server/src/middlewares/auth.ts`
- `requireRole(...roles)` middleware for role-based access control
- Roles: contractor (own data only), pm (jobs/line items/invites), ops (full read + actions), owner (full access + audit log)

## API Routes

### Auth
- `POST /api/auth/login` — Login, returns JWT + user info
- `GET /api/auth/me` — Get current user (auth required)
- `POST /api/auth/register/:token` — Register as contractor via invite (public, multipart/form-data)

### Jobs
- `GET /api/jobs` — Get jobs (auth required; contractors see only assigned jobs with lineItemCount and totalBudgeted)
- `POST /api/jobs` — Create job (pm/owner only)
- `GET /api/jobs/:id` — Get job with line items (contractors see only their assigned line items)

### Line Items
- `POST /api/jobs/:id/line-items` — Add line item (pm/owner only, auto-calculates total_budgeted)
- `POST /api/jobs/:id/line-items/import` — CSV import (pm/owner only, multipart file upload)
- `PATCH /api/line-items/:id` — Update line item, reassign from placeholder to real user (pm/owner only)

### Invites
- `POST /api/invites` — Create invite link with UUID token (pm/owner only)
- `GET /api/invites/:token` — Get invite context: jobAddress, lineItemTrade (public)

### Users (owner only)
- `GET /api/users` — All users without password_hash (owner only)
- `POST /api/users` — Create internal user: name, companyName, email, phone, username, password, role (pm|ops|owner only — contractor is not allowed here)

### Draw Requests
- `POST /api/draw-requests` — Submit draw request (contractor only; validates percents 0/20/40/60/80/100, budget enforcement, Asana stub)
- `GET /api/draw-requests` — List draw requests (contractor: own only; pm/ops/owner: all) — includes job address, contractor name, line item breakdown
- `GET /api/draw-requests/:id` — Full draw request detail (contractor: own only)

### Budget
- `GET /api/jobs/:id/line-items/budget` — Per-line-item budget: totalAuthorized, totalDrawn, remaining, maxRequestablePercent (contractor: own items only)

### Contractor Portal (Phase 10)
- `GET /api/contractor-portal/check?email=` — Public; returns {exists: bool} for email lookup
- `POST /api/auth/register/portal` — Public; register contractor account (multipart: name, email, phone, username, password, companyName, w9, achRouting, achAccount, achAccountType)
- `POST /api/contractor-portal/migrate` — Migrate old one_time_vendors to contractor accounts (secret-gated)

### Vendor Payments (Phases 7+10)
- `POST /api/vendor-payment-requests` — Auth required (contractor); JSON {job_id, description, amount_requested, invoice?}
- `GET /api/vendor-payment-requests` — List all requests (pm/ops/owner; ?status=pending|approved|rejected|all); LEFT JOINs both users and one_time_vendors
- `GET /api/vendor-payment-requests/vendors/list` — Contractor account list with request counts and approved totals (pm/ops/owner)
- `GET /api/vendor-payment-requests/line-item-budget/:lineItemId` — Budget info for price comparison (totalAuthorized, drawnToDate, remaining)
- `GET /api/vendor-payment-requests/:id` — Full detail (pm/ops/owner)
- `PATCH /api/vendor-payment-requests/:id/approve` — Approve; price comparison logic (match/over/under/missing); auto-creates CO for over-budget; body: {line_item_id} OR {new_line_item}
- `PATCH /api/vendor-payment-requests/:id/reject` — Reject with optional reason (pm/ops/owner)
- `GET /api/jobs/public` — Public; active jobs id+address for portal form
- `GET /api/jobs/:id/line-items/public` — Public; parent line items for approval modal
- `GET /api/line-items/:id/children/public` — Public; child line items for approval modal
- `GET /api/vendor-payment-requests/guest-link` — Generate portal link with token+job_id for contractor (pm/ops/owner)

### Other
- `GET /api/contractors` — List all contractors (pm/ops/owner only)
- `GET /api/healthz` — Health check

## Seed Data

Run: `pnpm --filter @workspace/scripts run seed`

Users: ethan (owner), judson (pm), napoleon (ops), marcus (contractor, marcus@example.com, Marcus Construction), derek (contractor, derek@example.com, Williams Remodeling) — all password123
Jobs: 412 Birchwood Lane (8 line items), 87 Maple Ridge Drive (8 line items)

## Frontend Routes

- `/` — Login (redirects to /dashboard if authenticated)
- `/dashboard` — Redirects to /jobs
- `/jobs` — Jobs list (PM/ops/owner: all jobs; contractors: assigned jobs)
- `/jobs/new` — Create job (pm/owner only)
- `/jobs/:id` — Job detail with line items
- `/jobs/:id/line-items/new` — Add line item (pm/owner only)
- `/jobs/:id/import` — CSV import (pm/owner only)
- `/jobs/:id/invite` — Send invite link (pm/owner only, ?lineItemId=X optional)
- `/register/:token` — Contractor registration (PUBLIC, no auth required)
- `/team` — Team member list (owner only)
- `/team/new` — Add team member form (owner only)
- `/jobs/:id/draw-request/new` — Draw request builder (contractor only) — percent selector per assigned line item, work description, localStorage draft
- `/jobs/:id/draw-request/review` — Review and submit draw request (contractor only) — reads from localStorage draft, POSTs to API
- `/draw-requests` — My payment request history (contractor: own; pm/ops/owner: all) — expandable accordion with line item breakdown
- `/contractor-portal` — Contractor payment portal (PUBLIC): email check → login or register → payment request form → success
- `/vendor/pay`, `/vendor-pay` — Redirect to `/contractor-portal`
- `/vendor-payments` — Redirect to `/draw-requests`

## Key Frontend Hooks

- `src/hooks/use-auth.tsx` — AuthContext: { user, token, isLoading, login, logout }
- `src/hooks/use-jobs.ts` — useJobs(), useJob(id), useCreateJob()
- `src/hooks/use-line-items.ts` — useCreateLineItem(), useUpdateLineItem()
- `src/hooks/use-invites.ts` — useCreateInvite()
- `src/hooks/use-contractors.ts` — useContractors()
- `src/hooks/use-draw-requests.ts` — useLineItemBudgets(jobId), useDrawRequests(), useDrawRequest(id), useCreateDrawRequest()

## Navigation

- PM/ops/owner navbar: "Jobs" → /jobs, Logout (owners also see "Team")
- Contractor navbar: "My Jobs" → /jobs, "My Requests" → /draw-requests, Logout

## Draw Request Flow (Phase 3)

Draft state between builder and review pages is stored in localStorage under `neumann_draw_draft` as JSON. Cleared on successful submit or cancel.

Budget calculation: `totalAuthorized = totalBudgeted + approvedChangeOrderTotal`. Only draw requests with status `approved` or `paid` count toward `totalDrawn`. Contractors can only request in increments of 20% (0/20/40/60/80/100). Buttons above `maxRequestablePercent` are disabled.

Asana integration is stubbed via `createAsanaDrawTask()` in `draw-requests.ts` — logs payload to console. Replace with real API call when ready.
