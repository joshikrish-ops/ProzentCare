import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from "typeorm";
import { DATETIME_COLUMN_TYPE } from "../common/columnTypes";

export type SlaState =
  | "NOT_STARTED"
  | "RUNNING"
  | "PAUSED"
  | "COMPLETED"
  | "BREACHED"
  | "CANCELLED"
  | "NOT_ASSIGNED";

/**
 * Development plan §1.2 — the SLA-worker equivalent of `SupportTicketIndex`:
 * because each customer's `SlaInstance` rows live in that customer's own
 * isolated tenant store, the periodic SLA worker (Sprint 22) would
 * otherwise have to open every tenant connection on every evaluation cycle
 * to find instances that need a warning/breach check. This denormalized
 * master-store projection lets that worker instead run one query here to
 * find due/at-risk instances, and go to the specific tenant connection only
 * for the instances that actually need action.
 *
 * Keyed by `slaInstanceId` (not `ticketId`) because a reopened ticket gets
 * a brand-new `SlaInstance` per cycle (development plan §3 "always new
 * cycle, prior cycle immutable") — this index has one row per cycle, same
 * as the tenant store does, with `isActive` marking which cycle (if any)
 * is the current one for that ticket.
 *
 * Written by `modules/sla/slaInstanceIndexService.ts` (Sprint 21's
 * initialization hook, then Sprint 22's worker on every state change) —
 * same "best-effort, retried, never the source of truth" contract as
 * `SupportTicketIndex`. No rows exist yet in Sprint 19 — this migration
 * only creates the table; nothing writes to it until Sprint 21.
 */
@Entity("sla_instance_index")
export class SlaInstanceIndex {
  @PrimaryColumn({ name: "sla_instance_id", type: "varchar", length: 36 })
  slaInstanceId!: string;

  @Index()
  @Column({ name: "ticket_id", type: "varchar", length: 36 })
  ticketId!: string;

  @Column({ name: "ticket_number" })
  ticketNumber!: string;

  @Index()
  @Column({ name: "customer_id", type: "varchar", length: 36 })
  customerId!: string;

  @Column({ name: "customer_name" })
  customerName!: string;

  @Column({ name: "sla_policy_id", type: "varchar", length: 36 })
  slaPolicyId!: string;

  @Column({ name: "sla_policy_version_id", type: "varchar", length: 36 })
  slaPolicyVersionId!: string;

  @Column({ name: "priority_id", type: "varchar", length: 36 })
  priorityId!: string;

  @Column({ name: "priority_code" })
  priorityCode!: string;

  // `type: "varchar"` explicit for the same reason `SlaInstance.ts`'s own
  // `responseState`/`resolutionState` columns need it (see that file's doc
  // comment) — `SlaState` is declared in *this* file, so today's
  // same-file-only transpilation happens to resolve it correctly without
  // the annotation, but that's fragile (a future refactor that moves this
  // type elsewhere, or a different transpile pipeline, could silently
  // reintroduce the same "Data type \"Object\" ... is not supported"
  // failure) — explicit here too, defensively, at zero cost.
  @Column({ name: "response_state", type: "varchar" })
  responseState!: SlaState;

  @Column({ name: "resolution_state", type: "varchar" })
  resolutionState!: SlaState;

  @Column({ name: "response_due_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  responseDueAt?: Date | null;

  @Column({ name: "resolution_due_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  resolutionDueAt?: Date | null;

  /** `false` once this cycle is superseded (ticket reopened -> new instance/row) or the ticket is closed — lets the worker's "find active instances" query stay a single indexed filter. */
  @Column({ name: "is_active", default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;

  @Column({ name: "responded_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  respondedAt?: Date | null;

  @Column({ name: "resolved_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  resolvedAt?: Date | null;

  @Column({ name: "response_target_minutes", type: "int", nullable: true })
  responseTargetMinutes?: number | null;

  @Column({ name: "resolution_target_minutes", type: "int", nullable: true })
  resolutionTargetMinutes?: number | null;

  @Column({ name: "paused_minutes", type: "int", nullable: true })
  pausedMinutes?: number | null;
}
