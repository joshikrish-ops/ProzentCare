# ProzentCare

Prozent ITSM, help desk, support system.

A configurable customer support and ticket management platform: customers report application defects and service issues, and a vendor support team receives, assigns, investigates, resolves and closes them. See `ProzentCare_PRD_Phase_1.md` for the full product requirements and `ProzentCare_Development_Plan.md` for the phase-wise build plan this code follows.

## Status

**Phase 1, Sprint 1 (Foundation) + Sprint 2 (Authentication & RBAC)** — implemented and verified end-to-end against real databases, not just typechecked. See `backend/README.md` and `frontend/README.md` for what's built, what's next, and how the two portability/architecture decisions (schema-per-tenant, MySQL/MSSQL/PostgreSQL support) actually get implemented in code.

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

Sprint 3 (Customer Management) — tenant store provisioning (the schema-per-tenant `TenantConnectionManager`, currently a stubbed contract in `backend/src/database/tenant-connection-manager.ts`), then Sprint 4 onward per the development plan.
