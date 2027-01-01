import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type OutboxStatus = "PENDING" | "DELIVERED" | "FAILED";

@Entity("outbox_events")
export class OutboxEvent extends UuidEntity {
  @Column({ name: "event_type", type: "varchar", length: 50 })
  eventType!: string;

  @Column({ name: "aggregate_id", type: "varchar", length: 36 })
  aggregateId!: string;

  @Column({ name: "schema_version", type: "int" })
  schemaVersion!: number;

  @Column({ name: "payload", type: "text", nullable: true })
  payload?: string | null;

  @Column({ name: "correlation_id", type: "varchar", length: 36, nullable: true })
  correlationId?: string | null;

  @Column({ name: "status", type: "varchar", length: 30 })
  status!: OutboxStatus;

  @Column({ name: "attempts", type: "int" })
  attempts!: number;

  @Column({ name: "last_error", type: "varchar", length: 500, nullable: true })
  lastError?: string | null;

  @Column({ name: "next_attempt_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  nextAttemptAt?: Date | null;

  @CreateDateColumn({ name: "occurred_at", precision: FINE_DATETIME_PRECISION })
  occurredAt!: Date;

  @Column({ name: "delivered_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  deliveredAt?: Date | null;
}
