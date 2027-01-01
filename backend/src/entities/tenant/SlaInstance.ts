import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, Unique, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { Ticket } from "./Ticket";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";
import { SlaState } from "../master/SlaInstanceIndex";

/**
 * Phase 2 PRD — the live SLA tracker for one ticket cycle. Lives in the
 * tenant store (development plan §1.1: per-ticket transactional data,
 * alongside `TicketHistory`/`TicketComment`), with a real same-store
 * relation to `Ticket` (unlike its own references to master-store rows
 * below, which are plain UUIDs per this codebase's established cross-store
 * convention — see `Ticket.applicationId`'s doc comment).
 *
 * `cycleNumber` + `@Unique(["ticket", "cycleNumber"])` implements
 * development plan §3's confirmed decision: reopening a ticket always
 * starts a brand-new `SlaInstance` (cycle N+1) rather than resuming or
 * editing the previous one, which stays immutable history. `isActive`
 * marks the current cycle so callers don't have to compute
 * `MAX(cycleNumber)` themselves.
 *
 * `slaPolicyId`/`slaPolicyVersionId`/`priorityIdAtCreation` are the
 * snapshot development plan §3's "Priority-change SLA: never
 * auto-recalculate" decision requires — once initialized (Sprint 21), a
 * ticket's priority can change without touching this row's targets.
 * `responseTimeMinutes`/`resolutionTimeMinutes` are themselves copied from
 * the matching `SlaPolicyRule` at creation time for the same reason: this
 * row must keep working (and keep meaning the same thing) even if the
 * source policy/version/rule is edited or deleted later.
 */
@Entity("sla_instances")
@Unique(["ticket", "cycleNumber"])
export class SlaInstance extends UuidEntity {
  @ManyToOne(() => Ticket, { onDelete: "CASCADE" })
  @JoinColumn({ name: "ticket_id" })
  ticket!: Ticket;

  @Column({ name: "cycle_number", type: "int", default: 1 })
  cycleNumber!: number;

  @Column({ name: "sla_policy_id", type: "varchar", length: 36 })
  slaPolicyId!: string;

  @Column({ name: "sla_policy_version_id", type: "varchar", length: 36 })
  slaPolicyVersionId!: string;

  @Column({ name: "priority_id_at_creation", type: "varchar", length: 36 })
  priorityIdAtCreation!: string;

  @Column({ name: "response_time_minutes", type: "int" })
  responseTimeMinutes!: number;

  @Column({ name: "resolution_time_minutes", type: "int" })
  resolutionTimeMinutes!: number;

  // `type: "varchar"` is required, not cosmetic: `SlaState` is imported from
  // a different file (`../master/SlaInstanceIndex`), and TypeScript's
  // decorator-metadata emission can only recognize "this union is all
  // string literals -> serialize as String" when the union's definition is
  // visible in the same file being compiled. Across a cross-file type-only
  // import, `design:type` falls back to `Object`, which every engine's
  // TypeORM driver rejects outright ("Data type \"Object\" ... is not
  // supported") — found live during Sprint 21's verification (the first
  // sprint to actually write a row here), on Postgres specifically, because
  // `ts-node-dev --transpile-only` (the dev server) transpiles each file in
  // isolation with no cross-file symbol resolution, unlike `ts-jest`'s
  // full-program typecheck, which is why the integration suite never
  // caught it. The DB column has always been a plain `varchar` (see this
  // table's migration) — this is a metadata-only fix, no schema change.
  @Column({ name: "response_state", type: "varchar", default: "NOT_STARTED" })
  responseState!: SlaState;

  @Column({ name: "resolution_state", type: "varchar", default: "NOT_STARTED" })
  resolutionState!: SlaState;

  @Column({ name: "response_due_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  responseDueAt?: Date | null;

  @Column({ name: "resolution_due_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  resolutionDueAt?: Date | null;

  @Column({ name: "responded_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  respondedAt?: Date | null;

  @Column({ name: "resolved_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  resolvedAt?: Date | null;

  /** Total minutes this cycle has spent paused (Sprint 22 accumulates this from `SlaPause` rows) — kept denormalized here so due-date math never has to re-sum the pause history on every read. */
  @Column({ name: "total_paused_minutes", type: "int", default: 0 })
  totalPausedMinutes!: number;

  @Column({ name: "is_active", default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;

  @Column({ name: "response_breached_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  responseBreachedAt?: Date | null;

  @Column({ name: "resolution_breached_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  resolutionBreachedAt?: Date | null;

  @Column({ name: "calculation_mode", type: "varchar", nullable: true })
  calculationMode?: string | null;

  @Column({ name: "business_calendar_id", type: "varchar", nullable: true })
  businessCalendarId?: string | null;
}
