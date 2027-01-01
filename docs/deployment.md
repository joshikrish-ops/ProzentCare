# Production deployment (Sprint 10)

This is the checklist and runbook Sprint 10 produces to satisfy PRD §56's
"Phase 1 is ready for production" criteria. It is written for whoever
actually stands up the first real environment — some of it (which host,
which TLS certificate, which SMTP relay) is a decision only that person
can make, so this documents the *shape* of every decision and the exact
commands for the parts that are the same regardless.

## What Sprint 10 added, concretely

- `backend/Dockerfile`, `frontend/Dockerfile` (+ `frontend/nginx.conf`) —
  multi-stage, non-root, with container healthchecks.
- `docker-compose.prod.yml.example` — a full-stack (db + backend +
  frontend) compose file to copy and fill in, distinct from the repo
  root's existing `docker-compose.yml` (three bare database engines, for
  local portability testing only).
- This document.

**Honesty note:** the Dockerfiles were written and their build commands
(`npm ci`, `npm run build`) independently verified to succeed in this
sandbox, but the actual `docker build`/`docker run` could not be executed
here — no Docker daemon is reachable in this sandbox (`docker version`
connects as a client but there is no daemon socket). Run a real `docker
build` for both images as the first step of using any of this, before
trusting it further.

## 1. Choose and provision infrastructure

Not a code decision — pick what your organization actually operates:

- **Compute**: `docker-compose.prod.yml.example` is a reasonable
  single-host starting point; a real rollout likely wants a managed
  container platform (ECS/Cloud Run/AKS/etc.) instead. Either way, the
  same two Dockerfiles are the deployable artifact.
- **Database**: development plan §6.2 already notes this project's own
  primary working environment runs against a real remote MSSQL server —
  if that's the target, point `DB_ENGINE=mssql` at it; all three engines
  are equally supported (§1.9). A managed database service (RDS/Azure
  SQL/Cloud SQL) is strongly preferable to a self-hosted container for
  anything beyond a demo.
- **TLS**: terminate HTTPS in front of the frontend container (a managed
  load balancer, or a reverse proxy like Caddy/Traefik in front of the
  nginx container) — nothing in this app terminates TLS itself.
- **File storage** (ticket attachments): Phase 1 ships
  `LocalDiskStorageProvider` (development plan §0) — a named volume
  (`docker-compose.prod.yml.example`'s `pc_uploads`) works for a
  single-host deployment. Anything beyond one host needs either shared
  storage for that volume or a new `StorageProvider` implementation
  (S3/Azure/GCS — the interface in `backend/src/utils/storage.ts` is
  already the extension point the PRD's own "Future storage" list
  anticipates) before scaling the backend beyond one instance.

## 2. Secrets (never reuse sandbox/example values)

| Variable | How to generate |
|---|---|
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | `openssl rand -base64 48` (or equivalent) — distinct values, 32+ bytes each. Rotating either immediately invalidates every outstanding session/refresh token; that's a real user-facing event, not just a config change. |
| `DB_PASSWORD` | Your database provisioning process / secrets manager. |
| `SEED_SUPER_ADMIN_PASSWORD` | A strong, unique value — the seed script (`seedSuperAdmin.ts`) already logs a warning if this is still `ChangeMe123!` when `NODE_ENV=production`. Change it immediately after first login regardless (this is the seed value, not a permanent one). |
| `SMTP_*` | Your mail provider's credentials, if email notifications (Sprint 8) should actually send — unset, the app runs correctly with notifications logged instead of sent (useful for a soft-launch, not for real customer-facing use). |

Put these in a secrets manager or a `.env` file that is **never** committed
(the repo's `.gitignore` already excludes `backend/.env` — only
`.env.example`, with placeholder values, is version-controlled). None of
this app's Dockerfiles bake secrets into the image.

## 3. Build and deploy

```bash
# From the repo root, after copying docker-compose.prod.yml.example to
# docker-compose.prod.yml and filling in a real .env next to it:
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d
```

## 4. First-run database setup (every environment, once)

```bash
# Run once, against the target database, before the app is used for real:
# The production image holds compiled JavaScript only (no `src/`, no ts-node),
# so run the compiled files rather than the `npm run` development scripts.
docker compose -f docker-compose.prod.yml exec backend node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js
docker compose -f docker-compose.prod.yml exec backend node dist/seeds/run-seed.js
```

The seed is idempotent (backend-ci.yml's own "seed is idempotent"
step verifies this on every push) — re-running it later (e.g. after
adding a new permission in a future sprint) is always safe.

## 4a. Upgrading an existing environment

Do these in order. New tenants get the current schema when they are
provisioned; **existing tenants do not until step 4 is run**.

1. Take a database backup and an attachment-storage backup (section 6).
2. Deploy the new backend and frontend images, with traffic stopped.
3. Master store: `node node_modules/typeorm/cli.js migration:run -d dist/database/data-source.js`
4. Every tenant store: `node dist/scripts/runTenantMigrations.js --all`
   (also fills the ticket category in the support queue index).
5. Seed (safe to repeat): `node dist/seeds/run-seed.js`
6. Check `GET /health`, sign in as support and as a customer, open an
   existing ticket, then restore traffic.

From a source checkout the equivalents are `npm run migration:run`,
`npx ts-node --transpile-only src/scripts/runTenantMigrations.ts --all`
and `npm run seed`.

## 4b. Rollback

The Phase 1 completion migrations only add nullable/defaulted columns and a
table, so the usual rollback is **redeploy the previous images and leave the
schema as it is**. Do not run `migration:revert` in production: it drops the
new columns and the data in them.

Restore the backup from step 1 only if data was damaged, and note that it
discards every ticket and comment created since the backup. Follow
`backend/docs/backup-restore.md`.

## 4c. Ownership (fill in before go-live)

| Item | Value |
|---|---|
| Responsible administrator | _to be named_ |
| Backup location (off the application host) | _to be decided_ |
| Backup schedule and retention | _to be decided_ |
| Last successful restore test in this environment | _none yet_ |

## 5. Health checks and monitoring hooks already built in

- `GET /health` (no auth, no database touch — `app.ts`) is what both
  Dockerfiles' own `HEALTHCHECK` and any external uptime/load-balancer
  health probe should call.
- `backend`'s structured logs (winston, `LOG_LEVEL`) go to stdout/stderr —
  wire up whatever log aggregation your platform provides (CloudWatch,
  Loki, etc.); nothing in this app writes to a local log file that would
  need rotating.
- `GET /audit-logs` (Sprint 9) is the compliance/security audit trail —
  point a retention/export policy at it if your organization requires
  audit log retention beyond what's convenient to query live.

## 6. Backups

See `backend/docs/backup-restore.md` — verified in this sandbox for
Postgres and MySQL (real dump-and-restore, row counts compared), with the
MSSQL procedure documented but not executed against a real server here.
**Standing up an actual scheduled backup job, off-site storage, and a
retention policy is an environment-specific decision this sprint could
not make on your behalf** — do this before go-live, not after.

## 7. Go-live checklist (PRD §56, cross-referenced to what's verified where)

| §56 criterion | Status |
|---|---|
| Customer can securely log in / create a ticket / upload evidence / view status / communicate with support | Verified — every sprint's own Playwright pass, now also `test/integration/lifecycle.test.ts` |
| Support can receive/assign/process/resolve tickets | Verified — same |
| Customer can verify resolution / reopen where permitted | Verified — Sprint 6 |
| Support can close tickets | Verified — Sprint 6 |
| Dashboards are operational | Verified — Sprint 7 |
| Email notifications work | Verified with logging fallback (Sprint 8) — **sending real mail requires SMTP_* configured for your actual mail provider, not yet done for any real environment** |
| RBAC is enforced | Verified — `test/integration/rbac-security.test.ts`, backend-side, not just UI |
| Audit trail is available | Verified — Sprint 9 |
| Basic reports work | Verified — Sprint 9 |
| Backup is configured | Mechanism verified (§6 above) — **a scheduled job for your actual environment is still an open task** |
| Security testing is completed | This sprint's `test/integration/rbac-security.test.ts` + this doc's own review — see `backend/README.md`'s Sprint 10 section for the specific probes and the one real fix (CSV/formula injection) |
| UAT is completed | **Not something this sprint could complete on its own** — see `docs/uat-test-plan.md` for the checklist a real stakeholder needs to run through and sign off on |

Three rows above are marked as still open on purpose: this sprint could
verify mechanisms and write the runbook, but "send real customer email,"
"schedule a real backup job," and "get a human to sign off on UAT" are
inherently not things an automated pass can complete by itself.
