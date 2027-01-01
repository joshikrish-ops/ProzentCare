import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type InstanceStatus = "ACTIVE" | "COMPLETED";

@Entity("workflow_instances")
export class WorkflowInstance extends UuidEntity {
  @Column({ name: "ticket_id", type: "varchar", length: 36 })
  ticketId!: string;

  @Column({ name: "workflow_id", type: "varchar", length: 36 })
  workflowId!: string;

  @Column({ name: "workflow_version_id", type: "varchar", length: 36 })
  workflowVersionId!: string;

  @Column({ name: "current_state_id", type: "varchar", length: 36, nullable: true })
  currentStateId?: string | null;

  @Column({ name: "instance_status", type: "varchar", length: 30 })
  instanceStatus!: InstanceStatus;

  @Column({ name: "snapshot_json", type: "text", nullable: true })
  snapshotJson?: string | null;

  @Column({ name: "started_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  startedAt?: Date | null;

  @Column({ name: "completed_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  completedAt?: Date | null;

  @Column({ name: "last_transition_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  lastTransitionAt?: Date | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
