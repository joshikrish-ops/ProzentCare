import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { SlaPolicy } from "./SlaPolicy";
import { SupportLevel } from "./SupportLevel";
import { SupportGroup } from "./SupportGroup";
import { RESTRICT_ON_DELETE } from "../common/columnTypes";

export type EscalationTriggerType = "SLA_WARNING" | "SLA_BREACH" | "BREACH_DURATION" | "MANUAL";

/**
 * Phase 2 PRD — Escalation Management. A rule says "when trigger X fires
 * (optionally only while a ticket is still at support level Y), escalate
 * to support group Z." Sprint 19 ships identity/CRUD only — nothing reads
 * or evaluates these rules yet (that's Sprint 25's "automatic escalation");
 * this sprint's `ESCALATION_EXECUTE` permission exists so that evaluation
 * step has a permission to gate on when it's built, per this codebase's
 * "ship the permission alongside the schema it will need" convention.
 *
 * `slaPolicy` is nullable — a rule can be scoped to one policy or apply
 * globally (`null`), same "narrower scope is an addition, not a
 * requirement" shape as `SlaPolicy`'s own scope relations. `fromSupportLevel`
 * is nullable for the same reason (`null` = fires regardless of current
 * level). `targetSupportGroup` is required and `RESTRICT_ON_DELETE`: an
 * escalation rule with nowhere to escalate to is meaningless, so a group
 * still targeted by a rule can't be deleted out from under it.
 */
@Entity("escalation_rules")
export class EscalationRule extends UuidEntity {
  @Column()
  name!: string;

  @Column({ type: "varchar", nullable: true })
  description?: string | null;

  @ManyToOne(() => SlaPolicy, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "sla_policy_id" })
  slaPolicy?: SlaPolicy | null;

  // Explicit `type: "varchar"` defensively — `EscalationTriggerType` is
  // declared in this same file, so per-file transpilation resolves it
  // correctly today, but `TicketEscalation.ts` imports this exact type
  // across a file boundary and needed the same annotation to avoid a real
  // `DataTypeNotSupportedError` (see that file's doc comment) — made
  // explicit here too so this type's *source* file isn't the one exception.
  @Column({ name: "trigger_type", type: "varchar" })
  triggerType!: EscalationTriggerType;

  /** Only meaningful when `triggerType === "BREACH_DURATION"` — escalate again after the SLA has been breached this many additional minutes. */
  @Column({ name: "breach_duration_minutes", type: "int", nullable: true })
  breachDurationMinutes?: number | null;

  @ManyToOne(() => SupportLevel, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "from_support_level_id" })
  fromSupportLevel?: SupportLevel | null;

  @ManyToOne(() => SupportGroup, { onDelete: RESTRICT_ON_DELETE })
  @JoinColumn({ name: "target_support_group_id" })
  targetSupportGroup!: SupportGroup;

  /** Comma-separated extra notification addresses, same convention as `Ticket.tags`. */
  @Column({ name: "notify_emails", type: "varchar", nullable: true })
  notifyEmails?: string | null;

  @Column({ name: "is_active", default: true })
  isActive!: boolean;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;

  @Column({ name: "customer_id", type: "varchar", nullable: true })
  customerId?: string | null;

  @Column({ name: "application_id", type: "varchar", nullable: true })
  applicationId?: string | null;

  @Column({ name: "priority_id", type: "varchar", nullable: true })
  priorityId?: string | null;

  @Column({ name: "severity_id", type: "varchar", nullable: true })
  severityId?: string | null;
}
