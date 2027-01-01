import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { Ticket } from "./Ticket";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

/** Who wrote a comment — a customer's own TenantUser, or a vendor-side master `User` (Support Manager/Engineer). Denormalized alongside `authorName` (see doc comment below) since the two possible author tables live in two different database connections. */
export type CommentAuthorType = "tenant_user" | "vendor_user";

/**
 * PRD §20/§21/§34/§36 `ticket_comments` — public comments AND internal
 * notes share this one table (`isInternal` is the discriminator), per the
 * PRD's own Phase 1 entity list (§34 names a single `ticket_comments`
 * table, not two). This is also where "internal notes never visible to
 * customers — enforce this at the query layer, not just the UI" (development
 * plan's Sprint 6 note) actually lives: modules/tickets/tickets.repository.ts's
 * `listComments()` takes an `includeInternal` flag, and the customer-portal
 * code path (modules/tickets/tickets.service.ts's `getById` as called from
 * the `authenticateTenant`-gated routes) always passes `false` — there is no
 * code path by which a customer request can read a row with
 * `isInternal: true`, regardless of what the UI does or doesn't render.
 *
 * `authorId`/`authorName`/`authorType`: a comment's author can be either a
 * customer (`TenantUser`, this very tenant store) or a vendor support user
 * (master-store `User`) — PRD §20 lists both as able to add public
 * comments, and §21 restricts internal notes to vendor/support users only
 * (enforced by which permission — `COMMENT_CREATE` vs `INTERNAL_NOTE_CREATE`
 * — a route requires, not by anything on this table). Since a vendor User's
 * name lives in the master store, `authorName` is denormalized at write
 * time — the same "no cross-database join is possible, so snapshot the
 * display name" choice already made for `SupportTicketIndex.assigneeName`.
 */
@Entity("ticket_comments")
export class TicketComment extends UuidEntity {
  @ManyToOne(() => Ticket, { onDelete: "CASCADE" })
  @JoinColumn({ name: "ticket_id" })
  ticket!: Ticket;

  @Column({ name: "author_id", type: "varchar", length: 36 })
  authorId!: string;

  @Column({ name: "author_name" })
  authorName!: string;

  @Column({ name: "author_type" })
  authorType!: CommentAuthorType;

  @Column({ name: "is_internal", default: false })
  isInternal!: boolean;

  @Column({ type: "text" })
  comment!: string;

  // Fine precision — same reasoning as TicketHistory/TicketAttachment: a
  // support agent can add a comment moments after another event in the same
  // request-adjacent burst, and the timeline must still sort correctly.
  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
