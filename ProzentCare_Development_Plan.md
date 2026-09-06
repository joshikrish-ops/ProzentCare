# ProzentCare — Phase-Wise Development Plan

*Synthesized from `ProzentCare_PRD_Phase_1.md` and the `prozent-dev-standards` skill (lessons learned building Prozent/UPM). This plan reorders and annotates the PRD's own Sprint 1–10 breakdown so the mistakes documented in Prozent's history are designed out from day one, and it maps the PRD's "Future-Proofing" phases to concrete schema/architecture decisions Phase 1 must leave open.*

---

## 0. Decisions this plan assumes (confirm or override)

The PRD leaves a few technology choices open ("Prisma/Sequelize/TypeORM", "MySQL or PostgreSQL"). To keep this plan concrete, it assumes:

| Decision | Choice made | Why |
|---|---|---|
| ORM | **TypeORM** | Matches the dev-standards skill's per-tenant-DataSource pattern, and — now that MySQL, MSSQL, and PostgreSQL all need to be supported — TypeORM is one of the few options with first-class, actively maintained drivers for all three, so the same repository code runs against any of them. |
| Database engines | **MySQL, MSSQL, and PostgreSQL — all three, portably** | Confirmed requirement. This is the single biggest architectural constraint in this plan (see §1.1 and §1.9): it rules out relying on any engine-native trick that doesn't exist identically on all three (native cross-schema FKs, stored procedures, triggers, engine-specific column types). |
| Tenancy model | **Schema-per-tenant, via an engine-abstracted "tenant DataSource"** | Confirmed as the isolation level. Implemented above the SQL layer (§1.1) so the same tenant-isolation code works whether the underlying engine gives you a real schema namespace (Postgres, MSSQL) or not (MySQL, where "schema" and "database" are the same thing). |
| File storage | Local disk in Phase 1, behind a storage interface | PRD §23 explicitly requires storage to be abstracted from business logic so S3/Azure/GCS can be swapped in later without touching ticket/attachment code. |
| Sprint length / team | 2-week sprints, generic full-stack team | No team size given; adjust the sprint count in §3, not the sequencing, if actual velocity differs. |

Tenancy model and DB-engine coverage are now confirmed inputs, not assumptions; file storage and sprint cadence remain this plan's own working assumptions — flag either if they don't match what you intend.

---

## 1. Architecture decisions to lock in before Sprint 1

These aren't PRD line items — they're the things the dev-standards lessons-learned doc says cost real rework when skipped or deferred on Prozent. Doing them now is cheaper than retrofitting them after Sprint 3–4, which is when Prozent's own history shows the rework happened.

1. **Tenancy: schema-per-tenant, implemented as an engine-abstracted tenant DataSource.** Two stores exist: a **master store** (customer registry, applications/modules, global reference data — ticket types/categories/priorities/severities/statuses — vendor-side users/roles/permissions for Super Admin/Support Manager/Support Engineer/Read-Only, email templates) and one **tenant store per customer** (that customer's own Customer Admin/Customer User accounts, tickets, comments, attachments, ticket history). A `TenantConnectionManager` resolves and caches the right tenant DataSource per request — the same per-tenant-DataSource-caching pattern the dev-standards skill documents for Prozent — so application code always asks for "the tenant's connection" and never writes raw cross-store SQL. What a tenant store physically *is* stays entirely inside that manager: a schema on Postgres/MSSQL (both have real schema namespaces with working cross-schema FKs inside one database), a separate database on MySQL (where "schema" and "database" are the same concept, and cross-database FK enforcement isn't something to depend on). Because the vendor support team needs one unified ticket queue and one set of dashboards across *all* customers (PRD §25/§30) — unlike Prozent, where tenants never see each other — Phase 1 also needs a denormalized **support ticket index** in the master store (ticket number, customer, application, priority, severity, status, assignee, timestamps), kept in sync whenever a ticket is created or changed in a tenant store. That's what makes the cross-customer queue/dashboards one query against the master store instead of a fan-out across every tenant store. Keeping that index in sync is the plan's one real cross-cutting risk — see §1.9.
2. **Permission model, from the `permissions` table up.** Use `module:action` strings (PRD §9 already lists them: `TICKET_VIEW`, `TICKET_ASSIGN`, etc.) with a **deny-by-default** resolver. Every mutating screen — starting with the very first one built (Customer Management in Sprint 3, not Tickets in Sprint 5) — exposes independent `canCreate` / `canEdit` / `canDelete` / `canAssign` booleans from the API, never a single `isAdmin` flag the frontend infers roles from. On Prozent this was reworked after the fact on *every* settings screen; the fix is to make granular gating part of the module scaffold/template used for every new resource, not a screen-by-screen judgment call.
3. **One backend module template, used for every resource.** Per PRD §46: `controller / service / repository / routes / validation / types` per module, mounted through a centralized route table with a single `auth → tenant → permission` middleware chain, and a single `AppError` class feeding the standard error envelope in PRD §45. Build this template with the *first* module (Auth) and copy it for every module after — Customers, Applications, Tickets, etc. — rather than letting each module's shape drift.
4. **Shared frontend primitives, built before the second listing screen exists,** not per-page. Phase 1 has list screens for Customers, Users, Applications, Tickets (three separate queues), Reports, and Config — at least seven listing UIs. Building sort/search/column-visibility/filter/pagination once (the skill ships a working `Pagination.tsx` to start from) before Sprint 3's Customer list ships avoids seven slightly-different table implementations. Same logic for `Button`, `Toast`, `FormField`, `Skeleton`, and `ConfirmDeleteModal` (PRD implicitly needs all five: forms, notifications, loading states, and every delete/deactivate action in §26).
5. **Theme tokens from commit one.** Use `brand-*` / `dark-*` design tokens for primary actions and states, not raw Tailwind `blue-*`/`indigo-*`. Trivial to do at the start, expensive to sweep across every screen later.
6. **Audit + history as one utility, called from every mutation.** PRD wants both a generic `audit_logs` table (§33, all entities) and a ticket-specific `ticket_history` table (§22/§36) populated automatically. Write `logAudit()` / `logVersion()` as fire-and-forget utilities called from the service layer once, and make "call it" part of the module template from item 3 — not something added per-endpoint as an afterthought.
7. **Seed data for configurable reference tables, with tombstones.** Ticket Types, Categories, Priorities, Severities, Statuses (PRD §26.5) are DB-driven and admin-editable, and will be seeded with sensible defaults on setup. If a customer/admin *deletes* a seeded default, a later re-run of the seed script must not silently resurrect it — mark deliberate deletions with a tombstone the seed logic checks. Skipping this is a specific documented Prozent incident.
8. **New-entity dependents checklist.** Every new project/ticket-scoped entity (a new ticket type, a new custom field, a new config category) has "known dependents" — exports, reports, search, help content — that don't update themselves. There's no automatic mechanism catching this; treat "update dependents" as a mandatory line in the Definition of Done (PRD §55 already has a DoD — add this line to it) for any change that introduces a new scoped entity.
9. **Multi-engine portability constraints, enforced from Sprint 1, not audited before release.** Supporting MySQL, MSSQL, and PostgreSQL identically means: no stored procedures or triggers for tenant provisioning, ticket numbering, or support-index sync — do all of it in the service layer, in code, so behavior is identical regardless of engine; stick to TypeORM's portable column types and avoid engine-specific SQL in migrations; the ticket-number counter (Sprint 5) uses an application-level atomic increment (row lock + retry) rather than an engine-specific sequence/identity trick; and the support-index sync (§1.1) is an explicit outbox-and-reconcile step in application code, precisely because triggers don't behave identically across all three engines. Run the CI suite's migrations + core tests against all three engines starting Sprint 1 — a portability bug caught in Sprint 1 is a one-line fix; the same bug found in Sprint 9 can mean re-touching every module. Whether Phase 1 needs to *run* in production on all three simultaneously, or just be portable and CI-verified while shipping on one primary engine first, is an open call — see §6.

---

## 2. Phase 1 sequencing (Core Ticket Management)

The PRD's own Sprint 1–10 plan (§53) is sound; the changes below are re-sequencing and additions driven by §1, not a different scope.

**Sprint 1 — Foundation**
Repo, React+TS, Node+TS+Express, DB + TypeORM, env config, logging (Winston/Pino), centralized error handling (single `AppError`), `/api/v1` versioning, Swagger, CI/CD baseline.
**Added:** scaffold the backend module template (§1.3) and the shared frontend primitives (§1.4) here — as infrastructure, before any real screen needs them, not "when the second list page comes up." Also stand up the master store, the `TenantConnectionManager` abstraction (§1.1), and a CI pipeline that runs migrations plus the core test suite against MySQL, MSSQL, and PostgreSQL from day one (§1.9) — this is the sprint where a portability gap is cheapest to catch.

**Sprint 2 — Authentication & RBAC**
Users/Roles/Permissions/Role-Permissions tables, login/JWT/hashing, forgot/reset password, auth + authorization middleware, login UI, protected routes.
**Added:** `/auth/me` returns per-action permission booleans, not a role name the frontend branches on. Deny-by-default resolver (§1.2) built here, since everything after depends on it.

**Sprint 3 — Customer Management**
Customer CRUD, customer users, activation/deactivation.
**Added:** first real use of the shared list/table component and `ConfirmDeleteModal` (deactivation is a destructive-ish action — route it through the modal, not `window.confirm()`). Creating a customer now also **provisions its tenant store** (a schema on Postgres/MSSQL, a database on MySQL — §1.1) and runs tenant-level migrations plus seed data, transactionally with the master-store customer record. Treat a partially-provisioned tenant (customer row exists, tenant store doesn't, or vice versa) as a Sprint 10 failure-mode test case to design against now, not an edge case to discover in production.

**Sprint 4 — Application & Configuration**
Applications, Modules, Ticket Types, Categories, Priorities, Severities, Statuses.
**Note:** these five reference tables (types/categories/priorities/severities/statuses) are structurally near-identical (`id, name, code, description, status/level, timestamps`). Consider one generic "reference data" CRUD module/service driven by a table-config map, rather than five hand-built modules — less drift, and new configurable dimensions (there will be more, per §4) slot into the same pattern.
**Added:** seed + tombstone logic (§1.7) for these tables specifically, since they ship with defaults customers can edit or delete.

**Sprint 5 — Ticket Creation**
Ticket schema, **ticket number generator isolated as its own service** (PRD §15 explicitly asks for this so the `PC-000001` format can change later without touching ticket-creation logic; the counter itself lives in the master store as a portable atomic-increment — row lock + retry, not an engine-specific sequence — since numbers must stay globally unique across every tenant store, §1.9), creation API + validation (frontend and backend, per PRD §17), attachment upload behind the storage interface (§0), customer ticket list, ticket details.
**Added:** every ticket write also writes/updates its row in the master-store support ticket index (§1.1). Build this as an explicit, retryable step from the very first ticket-creation endpoint — it's much cheaper to make reliable now than to add once several endpoints already write tickets without it.

**Sprint 6 — Ticket Processing**
Support queue, assign/reassign, status/priority/severity change, public comments, internal notes (never visible to customers — enforce this at the query layer, not just the UI), ticket history, resolve/close/reopen.
**Added:** confirm every state-changing action here writes both `ticket_history` and `audit_logs` (§1.6), *and* keeps the master-store support ticket index (§1.1) in sync on every status/priority/severity/assignment change — same reliability discipline as the audit/history write, since this is the module with the most mutations in Phase 1 and the highest-value place to catch a missed sync in review.

**Sprint 7 — Dashboards**
Customer, Support, and Admin dashboards; KPI cards; status/priority/severity/application charts; engineer workload; ticket aging.
**Added:** the Customer dashboard queries that customer's own tenant store directly; the cross-customer Support and Admin dashboards query the master-store support ticket index (§1.1) instead of fanning out across every tenant store.

**Sprint 8 — Notifications**
Notification service + email service abstraction (so a future channel — Slack/Teams/webhooks, PRD Phase 5 — is an added channel, not a rewrite), templates with variable substitution, in-app notifications.

**Sprint 9 — Reports & Audit**
Ticket summary / customer / application / priority / severity / engineer / aging reports, CSV export, audit log viewer.
**Added:** this is where the §1.8 "new-entity dependents" discipline gets exercised for the first time in anger — every report and the CSV export need to already reflect whatever reference-data entities Sprint 4 added.

**Sprint 10 — QA & Production Readiness**
Unit/API/integration/UI/RBAC/security/file-upload/performance/cross-browser testing, backup/restore testing, UAT, production deployment.
**Added:** RBAC testing specifically verifies the granular per-action booleans from §1.2 are enforced on the backend, not just hidden in the UI — the single most common gap this pattern exists to prevent. Also run the full suite (§1.9) against MySQL, MSSQL, and PostgreSQL, and add tenant-provisioning failure/rollback and support-index reconciliation to the test matrix — these are the two new failure modes this architecture introduces that Prozent's own history has no precedent for.

---

## 3. Indicative timeline

At 2-week sprints: **Sprints 1–10 ≈ 20 weeks (~5 months)** to a production-ready Phase 1, assuming a steady small full-stack team (this is the PRD's own scope, not padded — adjust proportionally for actual team size/velocity). Sprints 3–4 and 7–9 have the most internal parallelizability (config CRUD, dashboards, and reports/notifications don't block each other) if more than one developer is available.

Treat 20 weeks as a floor, not a fixed number: schema-per-tenant provisioning and a genuine three-engine CI matrix (§1.1/§1.9) are real work Sprints 1 and 3 wouldn't have carried under a single-schema design. Re-baseline once Sprint 1 velocity is known.

---

## 4. Phase 1 → Future Phases: what must stay open

The PRD's own Phase 2–10 roadmap (§57) is long-range, but several of those phases only stay cheap if Phase 1's schema/architecture leaves room for them now. Concrete hooks to build into Phase 1:

| Future phase | What it needs | Phase 1 hook to leave in place |
|---|---|---|
| **Phase 2** — SLA Engine, Escalation, L1/L2/L3 | Time-based rules keyed to status/priority | `statuses` table already carries `is_initial` / `is_resolved` / `is_closed` flags (PRD §36) — keep these authoritative rather than hardcoding status names anywhere in code. |
| **Phase 3** — Workflow Designer, configurable transitions | Status transitions aren't hardcoded | Don't hardcode the New→Open→Assigned→…→Closed sequence in frontend or backend logic; treat it as data even in Phase 1, even though only one workflow exists. |
| **Phase 4** — Advanced/Executive dashboards | More dimensions to slice by | Dashboard APIs (§43) should be built as query-parameterized, not one hardcoded query per chart, so new slices don't mean new endpoints. |
| **Phase 5** — Email-to-ticket, Teams/Slack, webhooks | New inbound/outbound channels | Notification service abstraction from Sprint 8 is the extension point — new channel = new adapter, not new business logic. |
| **Phase 6** — Knowledge Base / Self-Service | Content tied to categories/applications | Categories (already app-scoped per PRD §13) are the natural link target — no Phase 1 change needed if categories stay app-scoped as specified. |
| **Phase 7** — Incident/Problem/Change/Release Management | New ticket "kinds" with different fields | `ticket_types` is already a configurable table (PRD §10) — resist the temptation to special-case "Defect" anywhere in code; every ticket type should flow through the same schema and APIs. |
| **Phase 8** — Automation Engine | Rule-triggered actions on ticket events | The audit/history event stream from §1.6 is the natural trigger source — keep it structured (entity, action, old/new value) rather than free-text. |
| **Phase 9** — AI features (classification, duplicate detection, etc.) | Structured ticket data + history | Falls out naturally if §1.6/§1.8 are followed — AI features consume the same structured event/entity data, nothing Phase-1-specific to add beyond keeping data clean. |
| **Phase 10** — CMDB/Assets, Enterprise SSO, multi-region/language | Scale and identity federation | Auth module (§1.2) should isolate the credential-check step behind an interface now, so SSO/SAML/LDAP later replaces one function, not the whole auth flow. The tenant-DataSource abstraction (§1.1) also means routing specific customers to region-specific database servers later is a `TenantConnectionManager` configuration change, not a rewrite. |

None of this is Phase 1 scope — it's the difference between "leave a seam" (cheap, do it now) and "build the feature" (expensive, do it later, correctly scoped when its own PRD exists).

---

## 5. Definition of Done (Phase 1, extended)

PRD §55's Definition of Done applies as written, plus the two items this plan adds:

- Granular `canCreate`/`canEdit`/`canDelete`/`canAssign` permissions are enforced **on the backend**, independently of what the frontend hides (§1.2).
- Any new scoped entity introduced by the change has its dependents (exports, reports, search, help content) updated in the same change (§1.8).

## 6. Open decisions worth an explicit yes/no before Sprint 1

1. ~~Tenancy model~~ — **resolved:** schema-per-tenant via an engine-abstracted tenant DataSource (§1.1).
2. **Does Phase 1 need to run in production on all three engines simultaneously** (e.g. different deployments/customers on different engines), or is "portable and CI-verified on all three, shipped on one primary engine first" sufficient (§1.9)? This changes how much of Sprint 10 goes to cross-engine testing versus depth on one engine.
3. **What consistency model is acceptable for the master-store support ticket index** (§1.1) — a near-real-time synchronous double-write with retry, or a slightly-lagged async outbox? This determines how much reconciliation tooling is genuinely Sprint 5/6 scope versus deferrable.
4. Confirm team size / sprint cadence so §3's timeline can be recalibrated from an assumption to a real estimate.
