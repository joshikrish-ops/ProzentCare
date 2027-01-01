import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type EmailDeliveryStatus = "PENDING" | "SENT" | "FAILED" | "CANCELLED";

/** PRD §73/§74 — one row per outgoing email: its state, attempts and last error. */
@Entity("email_deliveries")
export class EmailDelivery extends UuidEntity {
  @Column({ type: "varchar", length: 20 })
  channel!: string;

  @Column()
  recipient!: string;

  @Column()
  subject!: string;

  /** Null once sent, and always null for sensitive mail (account links carry tokens). */
  @Column({ name: "body_html", type: "text", nullable: true })
  bodyHtml?: string | null;

  @Column({ name: "body_text", type: "text", nullable: true })
  bodyText?: string | null;

  @Index()
  @Column({ name: "dedupe_key", type: "varchar", length: 64 })
  dedupeKey!: string;

  @Index()
  @Column({ type: "varchar", length: 20 })
  status!: EmailDeliveryStatus;

  @Column({ type: "int", default: 0 })
  attempts!: number;

  @Column({ name: "last_error", type: "varchar", nullable: true })
  lastError?: string | null;

  @Column({ name: "next_attempt_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  nextAttemptAt?: Date | null;

  @Column({ name: "sent_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  sentAt?: Date | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
