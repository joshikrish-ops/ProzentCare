import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { Ticket } from "./Ticket";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

/**
 * PRD §22/§36 `ticket_history` — the ticket timeline ("10:00 - Ticket
 * created", "10:05 - Assigned to John", ...). Sprint 5 only ever writes
 * one `eventType: "created"` row, from tickets.service.ts at creation time
 * — the development plan's Sprint 6 note is what adds the rest
 * (assignment, status/priority/severity changes, comments, resolution,
 * closure, reopen). The entity/table exists now, ahead of those writers,
 * for the same "build the module template's utility once, call it from
 * every mutation as it's added" reasoning as `logAudit()` (development plan
 * §1.6) — a later sprint should never need a migration just to add a new
 * *kind* of history event, only a new call site.
 *
 * `actorId` is nullable for a system-generated event with no human actor
 * (none exist yet in Sprint 5, but Sprint 6+ likely has one, e.g. an
 * automated SLA-driven change in a later phase).
 */
@Entity("ticket_history")
export class TicketHistory extends UuidEntity {
  @ManyToOne(() => Ticket, { onDelete: "CASCADE" })
  @JoinColumn({ name: "ticket_id" })
  ticket!: Ticket;

  /** e.g. "created" (Sprint 5); "assigned" / "status_changed" / ... (Sprint 6+). */
  @Column({ name: "event_type" })
  eventType!: string;

  /** Human-readable timeline line, e.g. "Ticket created". */
  @Column()
  description!: string;

  @Column({ name: "actor_id", type: "varchar", length: 36, nullable: true })
  actorId?: string | null;

  @Column({ name: "old_value", type: "varchar", nullable: true })
  oldValue?: string | null;

  @Column({ name: "new_value", type: "varchar", nullable: true })
  newValue?: string | null;

  // See columnTypes.ts's FINE_DATETIME_PRECISION and migration-utils.ts's
  // finePrecision() — matches the precision the hand-written tenant
  // migration actually gives this column, since "created"/
  // "attachment_uploaded" rows for the same ticket can be written
  // milliseconds apart within one request.
  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
