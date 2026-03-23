# Workspace

## Overview

NeumannDraw — a mobile-first construction draw management web application. This is Phase 1 (foundation).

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
- **Build**: esbuild (CJS bundle)
- **Auth**: JWT (jsonwebtoken), bcryptjs, stored in localStorage as `neumann_token`
- **Frontend**: React + Vite, wouter routing, Tailwind CSS, framer-motion

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── api-server/         # Express API server
│   └── neumann-draw/       # React frontend (mobile-first)
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts
│   └── src/seed.ts         # Database seed script
├── pnpm-workspace.yaml
├── tsconfig.base.json
├── tsconfig.json
└── package.json
```

## Database Schema (Phase 1)

All tables defined in `lib/db/src/schema/index.ts`:

- **users** — id, name, company_name, email, phone, username, password_hash, role (contractor|pm|ops|owner), first_payment_pending, created_at
- **invites** — id, token, job_id, line_item_id, created_by_user_id, used, created_at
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

- `POST /api/auth/login` — Login, returns JWT + user info
- `GET /api/auth/me` — Get current user (auth required)
- `GET /api/jobs` — Get jobs (auth required, contractors see only assigned jobs)
- `GET /api/healthz` — Health check

## Seed Data

Run: `pnpm --filter @workspace/scripts run seed`

Users:
- ethan / owner / password123
- judson / pm / password123
- napoleon / ops / password123
- marcus / contractor / password123 (Marcus Construction, first_payment_pending: true)
- derek / contractor / password123 (Williams Remodeling, first_payment_pending: false)

Jobs: 412 Birchwood Lane (8 line items), 87 Maple Ridge Drive (8 line items)

## Frontend Routes

- `/` — Login screen (redirects to /dashboard if authenticated)
- `/dashboard` — Protected dashboard (redirects to / if not authenticated)

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references. This means:

- **Always typecheck from the root** — run `pnpm run typecheck`
- **`emitDeclarationOnly`** — we only emit `.d.ts` files during typecheck
- **Project references** — when package A depends on package B, A's `tsconfig.json` must list B in its `references` array

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly` using project references
- `pnpm --filter @workspace/api-spec run codegen` — regenerates API client and Zod schemas
- `pnpm --filter @workspace/db run push` — pushes schema changes to database
- `pnpm --filter @workspace/scripts run seed` — seeds the database

## Packages

### `artifacts/api-server` (`@workspace/api-server`)

Express 5 API server. Routes live in `src/routes/` and use `@workspace/api-zod` for request and response validation and `@workspace/db` for persistence.

- `src/middlewares/auth.ts` — JWT auth middleware and requireRole helper
- `src/routes/auth.ts` — login and /me endpoints
- `src/routes/jobs.ts` — jobs listing (contractor-filtered)

### `artifacts/neumann-draw` (`@workspace/neumann-draw`)

React + Vite mobile-first frontend.

- `src/hooks/use-auth.tsx` — AuthContext, login/logout, token management
- `src/pages/login.tsx` — Login screen
- `src/pages/dashboard.tsx` — Dashboard placeholder
- `src/components/layout/navbar.tsx` — Top navbar with logout

### `lib/db` (`@workspace/db`)

Database layer using Drizzle ORM with PostgreSQL.

### `lib/api-spec` (`@workspace/api-spec`)

OpenAPI spec and Orval codegen config.

### `scripts` (`@workspace/scripts`)

Utility scripts including the seed script.
