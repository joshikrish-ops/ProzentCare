import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { Ticket } from "./Ticket";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

/**
 * PRD §16/§23/§36 `ticket_attachments`. `storageKey` is an opaque handle
 * into whatever `StorageProvider` is configured (utils/storage.ts) — local
 * disk in Phase 1, S3/Azure/GCS later (PRD §23: "file storage must be
 * abstracted from business logic") — never a raw filesystem path baked
 * into business logic or the DTO sent to the client. `fileName` is the
 * original, user-supplied name, kept only for display/download — never
 * used to build a filesystem path (see utils/storage.ts's sanitization).
 *
 * `onDelete: "CASCADE"` (unlike Application/ApplicationModule's RESTRICT):
 * an attachment has no independent existence once its ticket is gone —
 * there's no "reassign this attachment to another ticket" concept the way
 * there is for a module staying available after some other change. Phase 1
 * has no ticket-delete endpoint exposed anyway (PRD §42 lists one, Sprint 5
 * doesn't build it), so this is schema hygiene more than an active path
 * today.
 */
@Entity("ticket_attachments")
export class TicketAttachment extends UuidEntity {
  @ManyToOne(() => Ticket, { onDelete: "CASCADE" })
  @JoinColumn({ name: "ticket_id" })
  ticket!: Ticket;

  @Column({ name: "file_name" })
  fileName!: string;

  @Column({ name: "storage_key" })
  storageKey!: string;

  @Column({ name: "mime_type" })
  mimeType!: string;

  @Column({ name: "size_bytes", type: "int" })
  sizeBytes!: number;

  /** The TenantUser id who uploaded it. */
  @Column({ name: "uploaded_by", type: "varchar", length: 36 })
  uploadedBy!: string;

  /**
   * Round-2 gap-fix (Tier 4 #8 "Comment-level attachments") — set when this
   * file was attached alongside a specific comment/internal note rather
   * than the ticket as a whole; `null` for a plain ticket-level attachment
   * (every attachment before this sprint, and any future upload that
   * doesn't specify one). Plain column, not a `@ManyToOne` relation — same
   * "just an id, no ORM relation" choice already made for `uploadedBy`
   * above, here purely to avoid an extra join on every `listAttachments`
   * call. The FK constraint itself (`ON DELETE SET NULL`) still lives at
   * the DB level — see migrations/tenant/1700000001100-AddCommentAttachmentLink.ts.
   */
  @Column({ name: "comment_id", type: "varchar", length: 36, nullable: true })
  commentId?: string | null;

  // See TicketHistory.ts's comment — multiple files in one upload can be
  // persisted milliseconds apart, so this needs the same fine-grained
  // precision to list back in the order they were uploaded.
  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
