import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

/**
 * PRD §27's "In-app" channel, vendor side — one row per notification shown
 * to a vendor `User` (Super Admin / Support Manager / Support Engineer /
 * Read-Only User). Lives in the master store because its recipient
 * (`recipientId`) is a master-store `User` id — the same reasoning
 * `entities/master/User.ts` itself documents for why vendor accounts never
 * live in a tenant store.
 *
 * The ticket a notification is about lives in a customer's own tenant
 * store, a different connection entirely — so, exactly like
 * `SupportTicketIndex`'s columns, `ticketId`/`ticketNumber` are plain
 * denormalized references with no foreign key, alongside `customerId`/
 * `customerName` so a click-through link (`/admin/tickets/:customerId/
 * :ticketId`) never needs a second lookup just to render the notification
 * list.
 *
 * See `entities/tenant/Notification.ts` for the customer-portal
 * (`TenantUser`) counterpart — same shape, different store, because a
 * customer's own notifications are exactly as customer-scoped as their
 * tickets are.
 */
@Entity("notifications")
export class Notification extends UuidEntity {
  @Column({ name: "recipient_id", type: "varchar", length: 36 })
  recipientId!: string;

  /**
   * The event this notification is for — one of the PRD §27 event codes
   * (`TICKET_ASSIGNED`, `TICKET_REASSIGNED`, `TICKET_REOPENED`, ...). Kept a
   * free `varchar`, not an enum, for the same reason `AuditLog.action` is:
   * this is a compile-time-checked constant at every call site
   * (`notifications/notifications.types.ts`'s `NotificationEvent`), not a
   * DB-level constraint.
   */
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

  @Column({ name: "customer_id", type: "varchar", length: 36, nullable: true })
  customerId?: string | null;

  @Column({ name: "customer_name", type: "varchar", nullable: true })
  customerName?: string | null;

  @Column({ name: "is_read", default: false })
  isRead!: boolean;

  @Column({ name: "read_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  readAt?: Date | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
