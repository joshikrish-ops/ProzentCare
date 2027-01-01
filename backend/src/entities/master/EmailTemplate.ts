import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

/**
 * PRD gap-fix (§31 "Configurable templates", §36's `email_templates`
 * entity) — see `claude/ProzentCare_PRD_Gap_Analysis.md` gap #5. Only ONE
 * row per notification event, keyed by `event` (one of `modules/
 * notifications/notifications.types.ts`'s `NOTIFICATION_EVENTS` values,
 * validated against that list at the service layer rather than a DB
 * constraint — same "compile-time-checked constant, not a DB enum"
 * treatment `AuditLog.action`/`Notification.type` already get).
 *
 * A row existing here means an admin has customized that event's wording;
 * `notifications.templates.ts`'s `renderNotificationEmail()` looks here
 * FIRST and falls back to its own hardcoded default template when no row
 * exists — so this table starts empty on every install (no seed data) and
 * every template keeps working out of the box, exactly as before this gap
 * was fixed. `resetToDefault()` just deletes the row, which is why there's
 * no separate "isDefault" flag to keep in sync.
 */
@Entity("email_templates")
export class EmailTemplate extends UuidEntity {
  @Index({ unique: true })
  @Column()
  event!: string;

  @Column()
  subject!: string;

  @Column({ name: "body_html", type: "text" })
  bodyHtml!: string;

  @Column({ name: "body_text", type: "text" })
  bodyText!: string;

  /** Denormalized at write time, same reasoning as every other actor-name column in this codebase — the record should still read correctly if the editing admin is later renamed or deleted. */
  @Column({ name: "updated_by_name", type: "varchar", nullable: true })
  updatedByName?: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
