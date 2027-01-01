import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

/**
 * The customer-portal counterpart to `entities/master/Notification.ts` —
 * one row per notification shown to a `TenantUser` (Customer Administrator
 * / Customer User). Lives in this customer's own tenant store, exactly like
 * `TicketComment`/`AuditLog`, because its recipient (`recipientId`) is a
 * `TenantUser` id from *this* tenant store specifically — a customer's own
 * notifications are exactly as customer-scoped as their tickets are.
 *
 * `ticketId` DOES have a real, same-store `tickets.id` to reference here
 * (unlike the master `Notification`'s denormalized, FK-less columns) — but
 * is still a plain nullable `varchar`, not a `@ManyToOne`, since a
 * notification should keep displaying (with a dead link) rather than
 * disappear if the underlying ticket row were ever removed; no delete path
 * exists for a ticket in this app today, but this is a smaller commitment
 * than an unnecessary FK.
 */
@Entity("notifications")
export class TenantNotification extends UuidEntity {
  @Column({ name: "recipient_id", type: "varchar", length: 36 })
  recipientId!: string;

  /** One of the PRD §27 event codes — see `notifications.types.ts`'s `NotificationEvent`. */
  @Column()
  type!: string;

  @Column()
  title!: string;

  @Column({ type: "text" })
  message!: string;

  @Column({ name: "ticket_id", type: "varchar", length: 36, nullable: true })
  ticketId?: string | null;

  @Column({ name: "ticket_number", type: "varchar", nullable: true })
  ticketNumber?: string | null;

  @Column({ name: "is_read", default: false })
  isRead!: boolean;

  @Column({ name: "read_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  readAt?: Date | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
