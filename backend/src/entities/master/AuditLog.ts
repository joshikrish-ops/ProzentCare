import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

/**
 * PRD §33's cross-cutting audit trail — Sprint 9. Deliberately scoped to
 * exactly the events PRD §33 lists that are NOT already covered by a
 * per-tenant record: Login, Logout, User changes, Configuration changes.
 * Every other item §33 names (Ticket creation/update/Assignment/
 * Reassignment/Status change/Priority change/Severity change/Comment/
 * Internal note/Attachment/Resolution/Closure/Reopen) already has its own
 * row written to the *tenant-scoped* `AuditLog` (`entities/tenant/
 * AuditLog.ts`, Sprint 6) at the moment it happens, in the same
 * transaction as the ticket mutation itself — see that sprint's dev-log
 * entry ("A broader, cross-cutting master-store audit trail ... is
 * explicit Sprint 9 scope") for why splitting it this way was the
 * deliberate call, not an oversight: a ticket event is inherently a single
 * customer's own record, while Login/Logout/User/Configuration changes are
 * vendor-side platform events with no tenant to scope them to.
 *
 * Same class name as `entities/tenant/AuditLog.ts`'s — no file imports
 * both (master `data-source.ts` vs. tenant `tenant-data-source.ts` each
 * only ever load their own store's entities), so, like `Notification`/
 * `TenantNotification` before a shared import forced a rename, there is no
 * collision to avoid here.
 */
@Entity("audit_logs")
export class AuditLog extends UuidEntity {
  /** Null for an anonymous action this log still wants to capture — e.g. a failed login against an email with no matching account (PRD §50: never confirm which). */
  @Column({ name: "user_id", type: "varchar", length: 36, nullable: true })
  userId?: string | null;

  /** Denormalized at write time, same reasoning as every other actor-name column in this codebase (`TicketHistory.actorId` alongside `TicketActor.name`, `Notification` fields, ...): the log must still read correctly if the user is later renamed or deleted. */
  @Column({ name: "user_name", type: "varchar", nullable: true })
  userName?: string | null;

  @Column({ name: "user_email", type: "varchar", nullable: true })
  userEmail?: string | null;

  /** A compile-time-checked constant at every call site (`modules/audit/auditLog.types.ts`'s `AUDIT_ACTIONS`), not a DB-level enum — same reasoning as `Notification.type`. */
  @Column()
  action!: string;

  /** "Session" (login/logout), "User", or one of the five PRD §26.5 configuration labels ("Ticket Type", "Category", "Priority", "Severity", "Status"). */
  @Column({ name: "entity_type" })
  entityType!: string;

  @Column({ name: "entity_id", type: "varchar", length: 36, nullable: true })
  entityId?: string | null;

  /**
   * PRD §33's audit record shape asks for "Old Value"/"New Value". This
   * log records the resulting state (and, where cheaply available at the
   * controller layer, none of the pre-image — see `auditLog.service.ts`'s
   * doc comment for why a full before/after diff was left out of this
   * cut), stored as opaque JSON text so one column shape serves every
   * entity type without a per-type schema.
   */
  @Column({ name: "old_value", type: "text", nullable: true })
  oldValue?: string | null;

  @Column({ name: "new_value", type: "text", nullable: true })
  newValue?: string | null;

  @Column({ name: "ip_address", type: "varchar", length: 64, nullable: true })
  ipAddress?: string | null;

  @Column({ name: "user_agent", type: "varchar", length: 500, nullable: true })
  userAgent?: string | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
