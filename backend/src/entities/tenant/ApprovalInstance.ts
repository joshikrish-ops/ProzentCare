import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type ApprovalStatus = "PENDING" | "APPROVED" | "REJECTED" | "CHANGES_REQUESTED" | "CANCELLED" | "EXPIRED";

@Entity("approval_instances")
export class ApprovalInstance extends UuidEntity {
  @Column({ name: "subject_type", type: "varchar", length: 30 })
  subjectType!: string;

  @Column({ name: "subject_id", type: "varchar", length: 36 })
  subjectId!: string;

  @Column({ name: "workflow_instance_id", type: "varchar", length: 36, nullable: true })
  workflowInstanceId?: string | null;

  @Column({ name: "definition_id", type: "varchar", length: 36 })
  definitionId!: string;

  @Column({ name: "transition_id", type: "varchar", length: 36, nullable: true })
  transitionId?: string | null;

  @Column({ name: "from_status_id", type: "varchar", length: 36, nullable: true })
  fromStatusId?: string | null;

  @Column({ name: "to_status_id", type: "varchar", length: 36, nullable: true })
  toStatusId?: string | null;

  @Column({ name: "name", type: "varchar", length: 200 })
  name!: string;

  @Column({ name: "status", type: "varchar", length: 30 })
  status!: ApprovalStatus;

  @Column({ name: "current_step", type: "int" })
  currentStep!: number;

  @Column({ name: "requested_by", type: "varchar", length: 36 })
  requestedBy!: string;

  @Column({ name: "requested_by_name", type: "varchar" })
  requestedByName!: string;

  @Column({ name: "snapshot_json", type: "text", nullable: true })
  snapshotJson?: string | null;

  @Column({ name: "due_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  dueAt?: Date | null;

  @Column({ name: "completed_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  completedAt?: Date | null;

  @Column({ name: "consumed_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  consumedAt?: Date | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
