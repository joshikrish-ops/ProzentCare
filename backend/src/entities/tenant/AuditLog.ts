import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

/**
 * PRD §33/§36 `audit_logs`. Scoped to this tenant store, alongside
 * `ticket_history`, rather than the master store — this sprint (Sprint 6,
 * per the development plan's own note: "confirm every state-changing
 * action here writes both `ticket_history` and `audit_logs`") only ever
 * writes an audit entry for a ticket mutation, and a ticket mutation is
 * inherently scoped to one customer's tenant store already (see Ticket.ts's
 * doc comment) — there is no cross-customer audit record this sprint needs.
 *
 * A broader, cross-cutting audit trail (login/logout, user management,
 * configuration changes — the rest of PRD §33's list, which spans the
 * master store) is explicitly its own line item in Sprint 9 ("Reports &
 * Audit" — "Audit log", "Audit viewer") in both the PRD's own sprint
 * breakdown (§53) and the development plan (§2) — building that generic
 * master-store mechanism now, ahead of its scheduled sprint, would be scope
 * creep into work this project has already deliberately sequenced later.
 *
 * `actorId`/`actorName` follow the same denormalization reasoning as
 * `TicketComment.authorId`/`authorName` — the actor is usually a vendor
 * `User` (a different database connection), so the display name is
 * snapshotted at write time rather than joined.
 *
 * Distinct from `TicketHistory`: `TicketHistory` is the human-readable
 * timeline PRD §22 shows on a ticket ("10:05 - Assigned to John");
 * `AuditLog` is the compliance-oriented record PRD §33 specifies (actor,
 * action, entity, entity id, old/new value, IP address, user agent,
 * timestamp) — every Sprint 6 mutation writes one row to each, from the
 * same transaction, so they can never drift out of sync with each other.
 */
@Entity("audit_logs")
export class AuditLog extends UuidEntity {
  @Column({ name: "actor_id", type: "varchar", length: 36 })
  actorId!: string;

  @Column({ name: "actor_name" })
  actorName!: string;

  /** e.g. "TICKET_ASSIGNED", "TICKET_STATUS_CHANGED", "TICKET_COMMENT_ADDED". */
  @Column()
  action!: string;

  /** e.g. "Ticket" — Phase 1 only ever audits ticket mutations (see doc comment above), but this stays a free field rather than an enum so Sprint 9's broader audit viewer doesn't need a schema change to add other entity types later. */
  @Column()
  entity!: string;

  @Column({ name: "entity_id", type: "varchar", length: 36 })
  entityId!: string;

  @Column({ name: "old_value", type: "varchar", nullable: true })
  oldValue?: string | null;

  @Column({ name: "new_value", type: "varchar", nullable: true })
  newValue?: string | null;

  @Column({ name: "ip_address", type: "varchar", nullable: true })
  ipAddress?: string | null;

  @Column({ name: "user_agent", type: "varchar", length: 500, nullable: true })
  userAgent?: string | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
