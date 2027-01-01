import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { Customer } from "./Customer";
import { Application } from "./Application";
import { TicketType } from "./TicketType";
import { Severity } from "./Severity";
import { DATETIME_COLUMN_TYPE } from "../common/columnTypes";

/**
 * Phase 2 PRD — SLA Policy identity and *scope* only (development plan
 * §1.1's placement decision: an `SlaPolicy` is cross-customer configuration,
 * so it lives in the master store like `Category`/`Priority`, even though
 * the `SlaInstance`s it produces are per-ticket tenant data). Everything
 * that affects how due dates are actually calculated — business calendar,
 * calculation mode, and the per-priority response/resolution targets —
 * lives one level down in `SlaPolicyVersion`/`SlaPolicyRule` instead, so a
 * policy can be revised (a new version) without losing history on
 * already-running `SlaInstance`s, which snapshot the version they were
 * created against (development plan §3 "Priority-change SLA": snapshotted,
 * never auto-recalculated).
 *
 * All four scope relations are nullable and use real same-store relations
 * (unlike `Ticket`'s plain-UUID references to these same tables, which
 * cross a store boundary) — `null` on any of them means "any" for that
 * dimension, e.g. a policy with `customer: null, application: null` applies
 * platform-wide, while one with a specific `customer` only applies to that
 * customer's tickets. Multiple policies can have overlapping scope on
 * purpose (PRD "policy precedence") — resolving which one wins for a given
 * ticket is the policy resolver's job (Sprint 21), not something this table
 * enforces with a uniqueness constraint.
 *
 * `SET NULL` on every scope relation (not `RESTRICT`) — deleting a
 * Customer/Application/TicketType/Severity should broaden an existing
 * policy's scope rather than block the delete or destroy the policy,
 * mirroring `Category.application`'s own `SET NULL` choice for the same
 * "config row outliving one of its scoping dimensions" reasoning. `Priority`
 * is deliberately NOT a scope dimension here — priority-level variation is
 * `SlaPolicyRule`'s job (one policy, many priority-specific rules), not a
 * second policy per priority.
 */
@Entity("sla_policies")
export class SlaPolicy extends UuidEntity {
  @Column()
  name!: string;

  @Column({ type: "varchar", nullable: true })
  description?: string | null;

  @ManyToOne(() => Customer, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "customer_id" })
  customer?: Customer | null;

  @ManyToOne(() => Application, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "application_id" })
  application?: Application | null;

  @ManyToOne(() => TicketType, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "ticket_type_id" })
  ticketType?: TicketType | null;

  @ManyToOne(() => Severity, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "severity_id" })
  severity?: Severity | null;

  /** Toggled by `PUT /sla/policies/:id/activate|deactivate` — only an active policy is considered by the (future) policy resolver. */
  @Column({ name: "is_active", default: false })
  isActive!: boolean;

  /** The vendor `User.id` that created this policy — plain `varchar(36)`, no FK, same treatment as `Application.createdBy` (populated going forward only). */
  @Column({ name: "created_by", type: "varchar", length: 36, nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;

  @Column({ name: "effective_from", type: DATETIME_COLUMN_TYPE, nullable: true })
  effectiveFrom?: Date | null;

  @Column({ name: "effective_to", type: DATETIME_COLUMN_TYPE, nullable: true })
  effectiveTo?: Date | null;
}
