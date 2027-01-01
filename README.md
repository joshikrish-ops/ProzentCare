# ProzentCare

Prozent ITSM, help desk, support system.

A configurable customer support and ticket management platform: customers report application defects and service issues, and a vendor support team receives, assigns, investigates, resolves and closes them. See `ProzentCare_PRD_Phase_1.md` for the full product requirements and `ProzentCare_Development_Plan.md` for the phase-wise build plan this code follows.

## Status

**Phase 1, Sprint 1 (Foundation) + Sprint 2 (Authentication & RBAC) + Sprint 3 (Customer Management) + Sprint 4 (Application & Configuration) + Sprint 5 (Ticket Creation)** — implemented and verified end-to-end against real databases, not just typechecked (including a real remote MSSQL server, which is what this project's own local environment currently runs against — see `backend/.env`). See `backend/README.md` and `frontend/README.md` for what's built, what's next, and how the two portability/architecture decisions (schema-per-tenant, MySQL/MSSQL/PostgreSQL support) actually get implemented in code.

```text
backend/    Node/Express + TypeORM API — portable across MySQL, MSSQL, PostgreSQL
frontend/   React + TypeScript UI — shared components, auth flow, permission-gated shell
docker-compose.yml            Local dev: all three database engines at once
.github/workflows/backend-ci.yml   CI: migrations + seed + tests against all three engines
```

## Quick start

```bash
# Backend
cd backend
cp .env.example .env   # edit DB_ENGINE/DB_*, JWT secrets
npm install
npm run migration:run
npm run seed
npm run dev             # http://localhost:4000, docs at /api/v1/docs

# Frontend (separate terminal)
cd frontend
npm install
npm run dev              # http://localhost:5173
```

Sign in with the seeded Super Administrator (`SEED_SUPER_ADMIN_EMAIL`/`SEED_SUPER_ADMIN_PASSWORD` in `backend/.env`, defaults `admin@prozentcare.local` / `ChangeMe123!`).

## What's next

Sprint 6 (Ticket Assignment & Workflow) onward per the development plan. Sprint 5 delivered ticket creation end to end: an isolated ticket-numbering service, a customer-facing support portal with its own tenant-token login (a TenantUser's email is only unique within their own customer, so login also takes a company code — see `backend/README.md#customer-portal-authentication-sprint-5`), multipart attachment upload behind the storage interface, and the cross-tenant support ticket index. Two real bugs were found and fixed during this sprint's own regression pass — a non-atomic ticket write and a MySQL-only timestamp-precision bug that scrambled ticket history ordering — see `backend/README.md#sprint-5-bugs-found-during-regression` for both.

Sprint 4 delivered Applications and a nested Application Modules module, plus the five PRD §26.5 configuration reference tables (Ticket Types, Categories, Priorities, Severities, Statuses) — four of them served by one generic, config-driven CRUD factory rather than four hand-built modules, with Categories kept bespoke because its uniqueness is scoped to an optional Application relation. See `backend/README.md#the-reference-data-factory-sprint-4` for how that split works, and `backend/README.md#portability-rules-read-before-adding-a-module` (rule 7) for a new MSSQL portability finding: raw migration DDL has no `"boolean"` type, only `"bit"`.

Sprint 3 delivered real schema-per-tenant provisioning (`backend/src/database/tenant-connection-manager.ts` is no longer a stub) plus a Customers module and a nested, tenant-scoped Customer Users module — see `backend/README.md#tenant-provisioning-sprint-3` for how it works and a MySQL-specific deployment note if this project is ever pointed at MySQL instead of MSSQL.
