ProzentCare — Phase 2 Development Plan (SLA Management & Escalation)

Synthesized from ProzentCare_Phase_2_Complete_PRD.md and the actual Phase 1 codebase as it exists today (post Round 3 remediation, Sprint 18). Phase 2's own PRD is thorough on SLA/escalation domain rules but — reasonably, since it wasn't written against this specific codebase — says nothing about where its 15 new tables live in a schema-per-tenant, three-engine-portable architecture, or how a per-minute SLA worker is supposed to evaluate tickets that are scattered across dozens of separate tenant databases. That gap is this plan's main job, the same role the original ProzentCare_Development_Plan.md played for Phase 1's tenancy model.

0. What this plan assumes carries over from Phase 1 unchanged

Everything in ProzentCare_Development_Plan.md §1 still applies: master store vs. tenant-store-per-customer, TenantConnectionManager, the controller/service/repository/routes/validation/types module template, deny-by-default module:action RBAC, logAudit/history-on-every-mutation, seed+tombstone for configurable reference tables, and — critically for Phase 2 — the multi-engine portability discipline: no stored procedures, no triggers, no engine-native scheduled jobs; every calculation happens in application code, using the existing datetimeType()/booleanType()/booleanDefault()/finePrecision()/restrictOnDelete() migration helpers for any new raw-DDL migration.

Confirmed directly from the current code (not assumed) before writing this plan:

Master store today: Role, Permission, RolePermission, User, SeedTombstone, Customer, Application, ApplicationModule, TicketType, Category, Priority, Severity, Status, TicketNumberCounter, SupportTicketIndex, Notification, AuditLog, EmailTemplate.
Tenant store today: TenantUser, Ticket, TicketAttachment, TicketHistory, TicketComment, AuditLog, TenantNotification.
Six seeded roles: Super Administrator, Customer Administrator, Customer User, Support Manager, Support Engineer, Read-Only User — matching PRD §82's model almost exactly, so Phase 2's permission grants map onto existing roles with no new role needed.
No background job/scheduler/queue infrastructure exists yet — no node-cron, no BullMQ/Redis, no setInterval-based worker anywhere in the codebase. The SLA Worker (PRD §58/§119/§122) is a genuinely new architectural component, not an extension of something already there.
The reference-data CRUD factory (config/referenceData.ts) exists and is reused below for the tables that are structurally simple enough to fit it.
1. Architecture decisions to lock in before Sprint 19
1.1 Master store vs. tenant store, table by table

The PRD's own §61-§72 lists 16 new tables without saying where they live. Applying this project's existing rule ("configuration and cross-customer data → master store; a single customer's own ticket-linked data → tenant store," the same split that put SupportTicketIndex in master and TicketHistory in tenant) gives an unambiguous answer for every one of them:

Table (PRD §61-§72)	Store	Why
sla_policies, sla_policy_versions	Master	Configuration, admin-managed, scoped by customer/application id (a reference to a customer, like Category.applicationId already is — not owned by one tenant store)
sla_policy_priorities / sla_policy_rules (per-priority response/resolution targets within a policy)	Master	Child rows of a master-store policy
business_calendars, business_calendar_hours, business_calendar_holidays	Master	Configuration; PRD §66/§103 lets a calendar be global/customer/application/policy-scoped — a tenant store has no way to hold something that can be assigned globally
support_levels, support_groups, support_group_members	Master	support_group_members.user_id points at the master User table (vendor staff) — this is staffing/org data, structurally identical to Role/RolePermission, not customer data
escalation_rules	Master	Configuration, same reasoning as sla_policies
sla_instances, sla_pauses, sla_events	Tenant	ticket_id/sla_instance_id foreign keys point at a specific customer's own tickets row — same reasoning that already put TicketHistory/TicketComment/tenant AuditLog in the tenant store instead of master
ticket_escalations	Tenant	Same reasoning — one customer's own ticket's escalation trail, alongside its ticket_history
Ticket table additions (sla_policy_id, current_support_level_id, current_support_group_id, escalation_count, last_escalated_at, first_response_at)	Tenant (columns on the existing tenant Ticket entity)	sla_policy_id/current_support_level_id/current_support_group_id are cross-store references to master rows, handled the same no-FK, application-validated way Ticket.applicationId/priorityId/etc. already are

This is the single most important decision in this plan — it determines everything downstream (which DataSource every new repository takes, how the worker is shaped, how reports are written). Get this wrong and Sprint 19 has to be redone.

1.2 The SLA Worker's multi-tenant fan-out problem (not addressed by the PRD at all)

PRD §58/§119/§122 describes a worker that "finds active SLAs" every minute — for this project, "active SLAs" are rows in sla_instances, which per §1.1 lives in every tenant store separately. A worker that naively opens every provisioned tenant's DataSource every minute (potentially dozens to hundreds of tenants) to check for due/breaching instances is exactly the "fan-out across every tenant store" problem ProzentCare_Development_Plan.md §1.1 already solved once for the cross-customer Ticket Queue, by introducing SupportTicketIndex in the master store.

Resolution: a new master-store SlaInstanceIndex table, denormalized the same way SupportTicketIndex is — one row per SLA instance, carrying ticketId, customerId, slaInstanceId, slaType, status, dueAt, startAt, pausedMinutes, cycleNumber — kept in sync by the same synchronous-double-write-with-retry pattern supportTicketIndexService.upsert()/.patch() already use whenever a tenant-store sla_instances row is created or changed. The worker then does exactly one cheap, indexed master-store query per cycle (WHERE status = 'RUNNING' AND dueAt <= now + warningWindow) to find which instances need attention, and only then opens the specific tenant connection(s) it actually needs to mutate — never a blind fan-out across every tenant, and never scanning completed historical rows (directly satisfying PRD §122's own "do not scan completed historical records every minute").

1.3 Worker implementation, given "no scheduler exists yet"

No BullMQ/Redis dependency exists in this stack today, and PRD §119/§120 explicitly leaves the mechanism open ("BullMQ/Redis, Windows Scheduled Task, Windows Service, database polling — fit deployment architecture"). Adding a message-queue dependency for one periodic job is disproportionate. Confirmed (§3): an in-process setInterval-based worker (src/modules/sla/workers/sla-worker.ts), started from server.ts alongside the Express app, gated by an SLA_WORKER_ENABLED/SLA_WORKER_INTERVAL_MS env var (default 60000ms, per PRD §35) so it can be disabled in a horizontally-scaled deployment with multiple app instances (to avoid N processes all racing the same cycle) in favor of exactly one designated instance, or swapped for a real Windows Scheduled Task hitting a new internal POST /internal/sla/tick endpoint if the Windows/Plesk deployment path from PRD §120 is chosen later. This keeps Phase 2 shippable without a new infrastructure dependency while leaving the swap-out point exactly where PRD §119 expects it.

1.4 Idempotency (PRD §36/§59)

A unique index on (sla_instance_id, event_type, threshold) on the tenant sla_events table (nullable threshold for non-threshold events like BREACHED/COMPLETED, which get their own natural one-per-cycle uniqueness via (sla_instance_id, event_type)) — the same "unique constraint, not application-level check-then-write" discipline already used for ticketNumber's uniqueness. The worker's writer does an idempotent upsert-or-skip on this constraint, so a worker cycle that overlaps a slow previous cycle (or a restart mid-cycle) can never double-fire a warning/breach.

1.5 Business-hours calculation stays application code, not a DB function

Consistent with the project's own "no raw SQL aggregates, no engine-specific SQL" rule (used for dashboards/reports date-bucketing since Sprint 7): a new BusinessHoursCalculator (pure TypeScript, unit-testable in isolation, no DB access) takes a calendar's working periods + holidays + timezone and a start instant + target minutes, and returns a due instant — entirely independent of Postgres/MySQL/MSSQL. This is also what makes PRD §129's calendar-edge-case testing (DST, leap years, month boundaries) a fast unit-test matter rather than a live-three-engines matter.

1.6 RBAC — new permissions, mapped onto existing roles

New module:action permissions per PRD §81: SLA_VIEW/CREATE/UPDATE/DELETE/ACTIVATE/DEACTIVATE, CALENDAR_VIEW/CREATE/UPDATE/DELETE, ESCALATION_VIEW/CREATE/UPDATE/DELETE/EXECUTE, SUPPORT_LEVEL_VIEW/CREATE/UPDATE, SUPPORT_GROUP_VIEW/CREATE/UPDATE/DELETE, SLA_REPORT_VIEW, SLA_DASHBOARD_VIEW. Mapped onto the six existing roles per PRD §82 (Super Admin: all; Support Manager: full SLA/escalation/support-group management + reports; Support Engineer: SLA_VIEW + ESCALATION_VIEW + ESCALATION_EXECUTE for manual escalation only, no rule/policy authoring; Customer Administrator/User: no new permissions — customer SLA visibility is a data-shaping decision in the DTO, same pattern Sprint 17's portal-reports used, not a new master-store permission; Read-Only: SLA_VIEW/SLA_REPORT_VIEW/SLA_DASHBOARD_VIEW only).

Carrying forward the lesson from Sprint 18's own incidental find: every one of these permissions only reaches a role at role-creation time in seedRolesAndPermissions.ts (Super Administrator is the sole exception, via its existing additive-only grantAllPermissions reconciliation). That means on the project's already-seeded environments (including the live MSSQL one), Support Manager/Engineer will not automatically receive these new permissions when Phase 2 ships — an admin will need to grant them via the existing Roles screen, exactly like Sprint 18's TICKET_CREATE gap for Support Engineer. Flag this explicitly in Sprint 19's own completion notes so it isn't rediscovered as a "bug" later.

1.7 SLA initialization hooks into ticketsService.create(), not a new create path

PRD §57/§113's "Create Ticket → Resolve Policy → Create SLA" belongs inside the existing, already-actor-agnostic ticketsService.create() transaction (the same method Sprint 18 proved works unchanged for both a tenant_user and a vendor_user actor) — not duplicated into the customer-portal and vendor-create paths separately. A new slaService.initializeForTicket(ds, ticket, meta) call is added inside that one transaction, so every ticket-creation entry point (portal, vendor Sprint-18 create, and any future one) gets SLA initialization for free, matching this codebase's established "shared service, thin controller" shape.

1.8 Escalation and SLA stay separate services, per the PRD's own §146 principle

modules/sla/* and modules/escalation/* as two sibling modules (matching PRD §144/§145's own component breakdown), with the SLA worker's breach/warning events as the only channel escalation listens on for automatic triggers (PRD §33/§147) — never a direct SLA-table read from the escalation module. This is what keeps Phase 3's future workflow/automation engine able to subscribe to the same SLA_BREACHED/SLA_WARNING event stream without touching escalation code, exactly as PRD §147 asks.

1.9 Notifications and dashboards/reports reuse existing infrastructure, not new ones
Notifications: 9 new templates (PRD §85, SLA_STARTED/WARNING/CRITICAL_WARNING/BREACHED/COMPLETED/PAUSED/RESUMED/TICKET_ESCALATED/MANUAL_ESCALATION) added to the existing notifications.templates.ts's {{var}} substitution mechanism and sent via the existing channel-based email.service.ts + master/tenant Notification/TenantNotification in-app stores — no new notification infrastructure.
Dashboards: a new GET /dashboard/sla* family reusing dashboards.repository.ts's "no raw SQL aggregate" discipline — the cross-customer Support/Executive SLA dashboards read the new master SlaInstanceIndex (exactly how the existing Admin/Support dashboards read SupportTicketIndex); the Customer SLA dashboard reads that one tenant's own sla_instances directly, mirroring Sprint 17's portal-reports precedent.
Reports: a new reports/sla/* family, keeping its own copy of small pure helpers (status/breakdown grouping) per this codebase's established per-module-duplication convention, reading the master SlaInstanceIndex + a similarly denormalized escalation-summary view rather than fanning out across tenants.
1.10 SLA-visible fields on customer-facing DTOs, not a new permission gate

PRD §41/§84 ("customers see status/due/remaining time; internal rules, groups, escalation reasons stay protected") is a DTO-shaping rule, not an RBAC rule — the existing authenticateTenant-gated ticket DTO simply never includes currentSupportGroupId, escalation reason text, or internal SLA operational fields, the same boundary already enforced for internal notes (Round 3 finding #6). No new tenant-side permission is needed; a TenantUser never touches the master SLA_* permissions at all, same as today.

2. Phase 2 sequencing

The PRD's own §141 ten-sprint outline is sound at the domain level; this plan keeps its sequence and content but numbers sprints continuing from Sprint 18 (Round 3's last sprint) and calls out, per sprint, what this project's actual architecture adds beyond the PRD's generic description.

Sprint 19 — SLA Foundation

Master-store entities/migrations: SlaPolicy, SlaPolicyVersion, SlaPolicyPriority (or a rules sub-table — decide the exact shape once policy CRUD is built), BusinessCalendar, BusinessCalendarHours, BusinessCalendarHoliday, SupportLevel, SupportGroup, SupportGroupMember, EscalationRule. Tenant-store entities/migrations: SlaInstance, SlaPause, SlaEvent, TicketEscalation, plus the six new Ticket columns (§1.1). New master SlaInstanceIndex (§1.2). New sla/escalation/support-levels/support-groups module skeletons (controller/service/repository/routes/validation/types, per the established template) with policy CRUD (GET/POST/PUT/DELETE /sla/policies, .../activate, .../deactivate, .../versions) and support-level/group CRUD. RBAC permissions from §1.6, seeded (with the retrofit caveat noted in Sprint 19's own completion write-up). No SLA calculation yet — this sprint is schema + CRUD + permissions only, same "foundation before engine" shape the PRD's own §141 describes.

Sprint 20 — Business Calendar

BusinessHoursCalculator (§1.5, pure TypeScript, unit-tested in isolation for weekday/weekend/holiday/partial-holiday/multi-period/DST/leap-year/month-boundary cases per PRD §129 — this is the sprint where most of PRD §129's test matrix actually gets exercised, cheaply, without needing three live databases). Calendar CRUD APIs (§75) and admin UI (§103) — hours/holidays as nested resources under a calendar, following the same "bespoke module, not the generic reference-data factory" choice Categories made in Sprint 4 (a calendar's hours/holidays are structurally nested, not a flat reference table).

Sprint 21 — SLA Engine

SlaPolicyResolver (precedence per PRD §11, single winner per policy scope, reject/prevent conflicting same-precedence active policies per PRD §11/§102), policy snapshotting (§7.23) and versioning (§7.24) into SlaInstance at creation time, wired into ticketsService.create() per §1.7. Due-date calculation via the Sprint 20 calculator. GET /tickets/:id/sla + /sla/history + /sla/events (§76).

Sprint 22 — SLA Lifecycle

The SLA Worker (§1.3) and SlaInstanceIndex sync (§1.2): pause/resume on configured status transitions (§27, wired into the existing changeStatus() mutation the same way support-index sync already piggybacks on it), first-qualifying-response completion for Response SLA (§7.7/§7.25 — "qualifying" means a public comment, not an internal note, reusing the existing isInternal discriminator), Resolved-status completion for Resolution SLA (§7.8/§7.26), warning thresholds (§16/§37/§38), breach detection (§18), idempotent event writes (§1.4), and reopen-cycle handling (§7.27/§20/§110 — new cycle_number, prior cycle immutable). This is the largest, highest-risk sprint in Phase 2 — the worker, the index sync, and the pause/resume state machine all land here together, so budget real regression time.

Sprint 23 — SLA UI

SLAStatusBadge, SLACountdown, SLAProgressBar, SLAPanel, SLATimeline, SLAWarningBadge (§125) on both the vendor Ticket Detail page and the customer portal ticket detail page, an At-Risk queue (§45) as a TicketQueuePage-style filtered view (reusing the shared filter-bar/pagination components per this project's §1.4 "build shared primitives once" rule from Phase 1), and new SLA queue filters (§46) added to the existing Ticket Queue/support-search filter bar.

Sprint 24 — L1/L2/L3

Support Levels/Groups/Members admin UI (a new "Support Management" section per PRD §142's navigation), current support level/group shown on the ticket detail page, and manual escalation (§32, POST /tickets/:id/escalate) with an EscalationDialog — level-ordering and direction validation (§114) enforced server-side, not just hidden client-side, per this project's standing RBAC discipline.

Sprint 25 — Automatic Escalation

Escalation Rule CRUD + admin UI (§104), rule evaluation triggered from the SLA Worker's own warning/breach event emission (§1.8 — escalation only ever reacts to an SLA_WARNING/SLA_BREACH event, never polls SLA tables itself), automatic target-group (and optional engineer) assignment (§113), max-escalation-level enforcement (§115, L3 ceiling by default) and loop prevention (§114), escalation notifications (§39/§87), and escalation history (§38, ticket_escalations).

Sprint 26 — Dashboards

GET /dashboard/sla, /compliance, /breaches, /at-risk, /escalations (§79) — Customer (§88), Support (§89) and Executive (§90) variants, per §1.9's index-vs-tenant-store read split, following the existing chart-component library and dataviz skill palette already established for Phase 1's dashboards.

Sprint 27 — Reports

reports/sla/* family (§80): compliance, response, resolution, customer, application, engineer, escalation, and ticket-aging (§47) reports, with CSV export reusing the existing utils/csv.ts RFC 4180 helper — extending, not duplicating, the Sprint 9 reports module's own conventions.

Sprint 28 — QA & Production Readiness

Functional/integration tests for policy resolution, calendar edge cases, pause/resume, breach/warning idempotency, reopen cycles, and escalation flows, run on Postgres and MySQL (MSSQL functional verification remains subject to the same live-environment constraint already open for Phase 1 — see the main Development Plan's "Next up" list); RBAC/security probes specifically for customer-isolation on every new SLA/escalation endpoint (PRD §83/§84/§134); a concurrency test proving the worker's idempotency constraint actually prevents double-processing under overlapping/restarted cycles (§136); a performance pass with a large synthetic sla_instances/SlaInstanceIndex population per PRD §135's 10k/50k/100k scenarios, checking the worker's per-cycle query stays indexed and bounded (§1.2/§122); documentation and UAT checklist updates.

3. Scoping decisions — confirmed (2026-09-14)

Four decisions that materially shape Sprints 21-22 were posed to the user directly, rather than silently defaulted; all four were answered with the recommended option:

Reopen SLA cycle (PRD §7.27/§20/§110): confirmed — always a new cycle. A reopened ticket always starts a fresh SLA cycle; the prior cycle's data stays immutable and reports distinguish cycles. No per-policy configurability for this in Phase 2.
Priority-change recalculation (PRD §7.28/§98): confirmed — never auto-recalculate. The originally-snapshotted policy/target (PRD §7.23) stands for the life of the cycle regardless of later priority changes; priority changes are still audited, just never silently rewrite an in-flight SLA. No "recalculate on priority change" toggle is in scope for Phase 2.
Worker deployment (§1.3): confirmed — in-process setInterval. Ships in Sprint 22 with zero new infrastructure dependency. A single-instance guard is only needed if the deployment ever runs multiple app instances behind a load balancer; the external-trigger (Windows Scheduled Task hitting an internal endpoint) swap-out point from §1.3 remains available later without a redesign.
Automatic escalation target (PRD §113): confirmed — leave unassigned in the target group. Automatic escalation moves a ticket to the target support level/group without assigning a specific engineer; workload balancing/round-robin assignment stays explicitly out of Phase 2 scope, matching the PRD's own "future scope" note.

None of these blocked starting Sprint 19 (policy/calendar/support-group CRUD needs none of them), and none require revisiting now that they're settled.

4. Definition of Done (Phase 2, extended)

Phase 1's Definition of Done (main Development Plan §5) applies unchanged, plus:

Every new SLA/escalation endpoint enforces customer-scope isolation on the backend (PRD §83), verified by a security-probe test, not just hidden in the UI — the same discipline §1.2 of the main plan already requires for canCreate/canEdit/etc.
Every new permission added mid-stream (per §1.6 above) has its "existing installs need an admin to grant this via the Roles screen" caveat stated explicitly in that sprint's own completion notes, so it's never mistaken for an automatic rollout.
Any new SLA/escalation event type is added to notifications.templates.ts and both the master/tenant notification stores in the same change that introduces the event — no event ships silently notification-less.
5. Phase 2 acceptance criteria

Carried forward from PRD §140 as the release checklist — all 25 items apply as written; this plan doesn't relax or reinterpret any of them, only sequences the work needed to satisfy them (§2 above) and resolves the four architectural gaps the PRD itself left open (§1.1, §1.2, §1.6, §1.8).

6. Implementation log

(To be filled in sprint by sprint, the same way ProzentCare_Development_Plan.md §7 records Phase 1's actual build history — real bugs found, deviations from this plan, and verification performed for each Sprint 19-28 entry. Empty until Sprint 19 starts.)