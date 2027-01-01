import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type DueWorkStatus = "PENDING" | "DONE" | "CANCELLED" | "FAILED";

@Entity("due_work")
export class DueWork extends UuidEntity {
  @Column({ name: "kind", type: "varchar", length: 30 })
  kind!: string;

  @Column({ name: "subject_id", type: "varchar", length: 36 })
  subjectId!: string;

  @Column({ name: "due_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  dueAt?: Date | null;

  @Column({ name: "status", type: "varchar", length: 30 })
  status!: DueWorkStatus;

  @Column({ name: "payload", type: "text", nullable: true })
  payload?: string | null;

  @Column({ name: "attempts", type: "int" })
  attempts!: number;

  @Column({ name: "last_error", type: "varchar", length: 500, nullable: true })
  lastError?: string | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
