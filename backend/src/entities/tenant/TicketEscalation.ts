import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { Ticket } from "./Ticket";
import { SlaInstance } from "./SlaInstance";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION, crossCascadeOnDelete } from "../common/columnTypes";
import { EscalationTriggerType } from "../master/EscalationRule";

export type TicketEscalationStatus = "PENDING" | "ACKNOWLEDGED" | "RESOLVED";

/**
 * Phase 2 PRD — a record of one escalation firing for one ticket. `ticket`
 * and `slaInstance` are real same-store relations (both live in this
 * tenant store); `escalationRuleId`/`fromSupportLevelId`/
 * `toSupportGroupId`/`acknowledgedBy` are plain-UUID, no-FK cross-store
 * references to master-store rows (`EscalationRule`/`SupportLevel`/
 * `SupportGroup`/vendor `User`), the same convention `Ticket` itself
 * already uses for `applicationId`/`priorityId`/etc.
 *
 * `slaInstance` is nullable because a `MANUAL` escalation (an engineer
 * explicitly escalating a ticket, not the SLA worker) may not be tied to
 * any SLA state at all.
 */
@Entity("ticket_escalations")
export class TicketEscalation extends UuidEntity {
  @ManyToOne(() => Ticket, { onDelete: "CASCADE" })
  @JoinColumn({ name: "ticket_id" })
  ticket!: Ticket;

  // onDelete: crossCascadeOnDelete("SET NULL") — see columnTypes.ts's doc
  // comment and migrations/tenant/1700000001200-AddSlaAndEscalation.ts's own
  // note: `tickets` reaches `ticket_escalations` two ways (directly, and via
  // `sla_instances`), which SQL Server disallows a second cascading FK into.
  @ManyToOne(() => SlaInstance, { nullable: true, onDelete: crossCascadeOnDelete("SET NULL") })
  @JoinColumn({ name: "sla_instance_id" })
  slaInstance?: SlaInstance | null;

  @Column({ name: "escalation_rule_id", type: "varchar", length: 36, nullable: true })
  escalationRuleId?: string | null;

  // `type: "varchar"` required — `EscalationTriggerType` is imported from a
  // different file (`../master/EscalationRule`), and TypeScript's
  // decorator-metadata emission can't resolve "all union members are
  // string literals -> String" across that file boundary under
  // `ts-node-dev --transpile-only`'s per-file transpilation (no cross-file
  // symbol resolution, unlike `ts-jest`'s full-program typecheck). Without
  // this, `design:type` falls back to `Object`, which TypeORM's
  // `EntityMetadataValidator` rejects outright on every engine — the exact
  // same latent bug `SlaInstance.ts`'s `responseState`/`resolutionState`
  // had (see that file's doc comment), found and fixed alongside it during
  // Sprint 21's live verification. The DB column has always been a plain
  // `varchar` — this is a metadata-only fix, no schema change.
  @Column({ name: "trigger_type", type: "varchar" })
  triggerType!: EscalationTriggerType;

  @Column({ name: "from_support_level_id", type: "varchar", length: 36, nullable: true })
  fromSupportLevelId?: string | null;

  @Column({ name: "to_support_group_id", type: "varchar", length: 36 })
  toSupportGroupId!: string;

  // `TicketEscalationStatus` is declared in this same file, so today's
  // per-file transpilation happens to resolve `design:type` correctly
  // without an explicit `type` here — but that's fragile in exactly the
  // way `triggerType` above demonstrates, so it's made explicit
  // defensively, at zero cost, rather than relying on that same-file
  // coincidence to keep holding.
  @Column({ type: "varchar", default: "PENDING" })
  status!: TicketEscalationStatus;

  @Column({ name: "triggered_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION })
  triggeredAt!: Date;

  @Column({ name: "acknowledged_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  acknowledgedAt?: Date | null;

  /** The vendor `User.id` who acknowledged this escalation — plain UUID, no FK, same cross-store convention as `Ticket.assignedTo`. */
  @Column({ name: "acknowledged_by", type: "varchar", length: 36, nullable: true })
  acknowledgedBy?: string | null;

  @Column({ type: "text", nullable: true })
  notes?: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;

  @Column({ name: "from_support_group_id", type: "varchar", nullable: true })
  fromSupportGroupId?: string | null;

  @Column({ name: "previous_assignee_id", type: "varchar", nullable: true })
  previousAssigneeId?: string | null;

  @Column({ name: "escalated_by_name", type: "varchar", nullable: true })
  escalatedByName?: string | null;
}
