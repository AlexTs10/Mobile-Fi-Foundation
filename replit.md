# Workspace

## Overview

NeumannDraw — a mobile-first construction draw management web application. Phase 1 (auth foundation) and Phase 2 (job & SOW management) are complete.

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

### Other
- `GET /api/contractors` — List all contractors (pm/ops/owner only)
- `GET /api/healthz` — Health check

## Seed Data

Run: `pnpm --filter @workspace/scripts run seed`

Users: ethan (owner), judson (pm), napoleon (ops), marcus (contractor, Marcus Construction), derek (contractor, Williams Remodeling)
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

## Key Frontend Hooks

- `src/hooks/use-auth.tsx` — AuthContext: { user, token, isLoading, login, logout }
- `src/hooks/use-jobs.ts` — useJobs(), useJob(id), useCreateJob()
- `src/hooks/use-line-items.ts` — useCreateLineItem(), useUpdateLineItem()
- `src/hooks/use-invites.ts` — useCreateInvite()
- `src/hooks/use-contractors.ts` — useContractors()

## Navigation

- PM/ops/owner navbar: "Jobs" → /jobs, Logout
- Contractor navbar: "My Jobs" → /jobs, Logout
