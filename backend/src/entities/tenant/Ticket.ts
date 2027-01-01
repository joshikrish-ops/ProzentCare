import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn, VersionColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE } from "../common/columnTypes";

/**
 * PRD §16/§17/§36 `tickets` — lives in the customer's own tenant store
 * (development plan §1.1), NOT the master store, alongside that customer's
 * comments/attachments/history.
 *
 * `applicationId`/`moduleId`/`ticketTypeId`/`categoryId`/`priorityId`/
 * `severityId`/`statusId` are plain UUID columns with NO foreign-key
 * constraint, on purpose: the rows they point at (Application,
 * ApplicationModule, TicketType, Category, Priority, Severity, Status) all
 * live in the MASTER store, a different database connection entirely (a
 * different physical database on MySQL) — there is no portable way to
 * express a real cross-database FK across all three engines, and §1.9
 * rules out relying on an engine-specific one. Referential integrity for
 * these is enforced in application code instead, at write time
 * (modules/tickets/referenceLookup.ts validates every id against the
 * master store before a ticket is ever created) — the same "application
 * code, not a DB constraint" choice already made for Category's scoped
 * uniqueness in Sprint 4, for the same cross-store reason.
 *
 * `ticketNumber` is globally unique (modules/tickets/ticketNumber.service.ts
 * allocates it from a master-store counter) but only indexed unique *within*
 * this tenant store — global uniqueness is a property of how it's
 * generated, not something this table could enforce on its own even if it
 * wanted to.
 */
@Entity("tickets")
export class Ticket extends UuidEntity {
  @Index({ unique: true })
  @Column({ name: "ticket_number" })
  ticketNumber!: string;

  @Column({ name: "application_id", type: "varchar", length: 36 })
  applicationId!: string;

  @Column({ name: "module_id", type: "varchar", length: 36, nullable: true })
  moduleId?: string | null;

  @Column({ name: "ticket_type_id", type: "varchar", length: 36 })
  ticketTypeId!: string;

  @Column({ name: "category_id", type: "varchar", length: 36, nullable: true })
  categoryId?: string | null;

  @Column({ name: "priority_id", type: "varchar", length: 36 })
  priorityId!: string;

  @Column({ name: "severity_id", type: "varchar", length: 36 })
  severityId!: string;

  /** Always the master `statuses` row with `isInitial: true` at creation time (PRD §14) — not customer-selectable, see tickets.service.ts. */
  @Column({ name: "status_id", type: "varchar", length: 36 })
  statusId!: string;

  /** Phase 3 PRD §22.13 — incremented on every update; stale transitions are rejected. */
  @VersionColumn({ default: 1 })
  version!: number;

  /** Phase 3 priority matrix inputs: HIGH, MEDIUM or LOW. */
  @Column({ type: "varchar", length: 10, nullable: true })
  impact?: string | null;

  @Column({ type: "varchar", length: 10, nullable: true })
  urgency?: string | null;

  /** Why the priority differs from the matrix, when someone or a rule set it. */
  @Column({ name: "priority_override_reason", type: "varchar", length: 500, nullable: true })
  priorityOverrideReason?: string | null;

  @Column()
  summary!: string;

  @Column({ type: "text" })
  description!: string;

  // --- Defect Information (PRD §16) ---
  @Column({ name: "expected_result", type: "text", nullable: true })
  expectedResult?: string | null;

  @Column({ name: "actual_result", type: "text", nullable: true })
  actualResult?: string | null;

  @Column({ name: "steps_to_reproduce", type: "text", nullable: true })
  stepsToReproduce?: string | null;

  // --- Environment (PRD §16) ---
  @Column({ name: "application_version", type: "varchar", nullable: true })
  applicationVersion?: string | null;

  @Column({ type: "varchar", nullable: true })
  environment?: string | null;

  @Column({ type: "varchar", nullable: true })
  browser?: string | null;

  @Column({ name: "operating_system", type: "varchar", nullable: true })
  operatingSystem?: string | null;

  @Column({ type: "varchar", nullable: true })
  device?: string | null;

  // --- Business Information (PRD §16) ---
  @Column({ name: "business_impact", type: "varchar", nullable: true })
  businessImpact?: string | null;

  @Column({ name: "users_affected", type: "int", nullable: true })
  usersAffected?: number | null;

  @Column({ name: "customer_reference", type: "varchar", nullable: true })
  customerReference?: string | null;

  /** Comma-separated (PRD §17 lists "Tags" as one optional field, not a repeatable one) — a real tag table is more structure than Phase 1 needs. */
  @Column({ type: "varchar", nullable: true })
  tags?: string | null;

  // --- Technical / business context (Phase 1 PRD §64.2, §64.3) ---
  @Column({ name: "api_reference", type: "varchar", nullable: true })
  apiReference?: string | null;

  @Column({ name: "database_reference", type: "varchar", nullable: true })
  databaseReference?: string | null;

  @Column({ name: "error_message", type: "text", nullable: true })
  errorMessage?: string | null;

  @Column({ name: "log_reference", type: "text", nullable: true })
  logReference?: string | null;

  @Column({ name: "business_process", type: "varchar", nullable: true })
  businessProcess?: string | null;

  @Column({ name: "desired_resolution_date", type: "varchar", nullable: true })
  desiredResolutionDate?: string | null;

  // --- Resolution, closure and reopen (Phase 1 PRD §64.4, §67, §68) ---
  @Column({ name: "resolution_summary", type: "text", nullable: true })
  resolutionSummary?: string | null;

  @Column({ name: "root_cause", type: "text", nullable: true })
  rootCause?: string | null;

  @Column({ name: "corrective_action", type: "text", nullable: true })
  correctiveAction?: string | null;

  @Column({ name: "workaround", type: "text", nullable: true })
  workaround?: string | null;

  @Column({ name: "resolution_version", type: "varchar", nullable: true })
  resolutionVersion?: string | null;

  @Column({ name: "resolved_by", type: "varchar", nullable: true })
  resolvedBy?: string | null;

  @Column({ name: "customer_verification", type: "varchar", nullable: true })
  customerVerification?: string | null;

  @Column({ name: "closure_reason", type: "varchar", nullable: true })
  closureReason?: string | null;

  @Column({ name: "closed_by", type: "varchar", nullable: true })
  closedBy?: string | null;

  @Column({ name: "reopen_reason", type: "varchar", nullable: true })
  reopenReason?: string | null;

  @Column({ name: "reopened_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  reopenedAt?: Date | null;

  /** The TenantUser id who submitted this ticket. */
  @Column({ name: "created_by", type: "varchar", length: 36 })
  createdBy!: string;

  // --- Sprint 6: Ticket Processing (PRD §18/§19/§25.3) ---

  /**
   * The master-store `User.id` of the assigned Support Manager/Engineer —
   * same "plain UUID, no FK, validated in application code
   * (modules/tickets/referenceLookup.ts's `resolveAssignableUser`)" pattern
   * as every other cross-store reference on this entity, for the same
   * reason (a different database connection entirely). `null` means
   * unassigned; PRD §19 Phase 1 scope is manual assignment to one
   * individual engineer only (round-robin/skill/workload-based assignment,
   * and assignment to a whole "support team" as a distinct concept from one
   * engineer, are explicitly Future in that section).
   */
  @Column({ name: "assigned_to", type: "varchar", length: 36, nullable: true })
  assignedTo?: string | null;

  /**
   * Set the moment a status carrying `isResolved: true` is applied, cleared
   * on reopen — kept off the `statuses` flags themselves (which describe a
   * status *definition*, not a specific ticket's timeline) so Sprint 7's
   * Aging Report (PRD §31 "Age of open tickets") and Sprint 9's reports
   * have a real timestamp to compute against instead of having to mine
   * `ticket_history` for the most recent matching event every time.
   */
  @Column({ name: "resolved_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  resolvedAt?: Date | null;

  @Column({ name: "closed_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  closedAt?: Date | null;

  // --- Phase 2: SLA Management & Escalation (development plan §1.1, Sprint 19) ---
  // All six nullable/defaulted so the tenant migration's ALTER TABLE ADD
  // COLUMN needs no backfill for existing rows (development plan §1.1) —
  // these are all plain-UUID, no-FK cross-store references to master-store
  // rows (SupportLevel/SupportGroup/SlaPolicy), same convention as every
  // other cross-store column on this entity, except `slaResponseState`/
  // `slaResolutionState`/`escalationLevel`, which are denormalized values
  // this tenant store owns outright.

  /** Current L1/L2/L3 tier — set at creation from the resolved SLA policy/support routing, changed by escalation. */
  @Column({ name: "support_level_id", type: "varchar", length: 36, nullable: true })
  supportLevelId?: string | null;

  /** Current assigned support group — distinct from `assignedTo` (one individual engineer); a ticket can be routed to a group before/without being assigned to a specific person. */
  @Column({ name: "support_group_id", type: "varchar", length: 36, nullable: true })
  supportGroupId?: string | null;

  /** The SLA policy resolved for this ticket at creation (Sprint 21) — kept here for quick reference without joining `sla_instances`. */
  @Column({ name: "sla_policy_id", type: "varchar", length: 36, nullable: true })
  slaPolicyId?: string | null;

  /** Denormalized copy of this ticket's current `SlaInstance.responseState` (Sprint 22 keeps it in sync) — lets the ticket queue/list render SLA status without a join or a second query per row. */
  @Column({ name: "sla_response_state", type: "varchar", nullable: true })
  slaResponseState?: string | null;

  @Column({ name: "sla_resolution_state", type: "varchar", nullable: true })
  slaResolutionState?: string | null;

  /** How many times this ticket has been escalated (across all its `TicketEscalation` rows) — a quick badge count; the actual history lives in `ticket_escalations`. */
  @Column({ name: "escalation_level", type: "int", default: 0 })
  escalationLevel!: number;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
