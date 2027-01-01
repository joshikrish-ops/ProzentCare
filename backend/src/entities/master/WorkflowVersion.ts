import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type WorkflowVersionStatus = "draft" | "published";

@Entity("workflow_versions")
export class WorkflowVersion extends UuidEntity {
  @Column({ name: "workflow_id", type: "varchar", length: 36 })
  workflowId!: string;

  @Column({ name: "version_number", type: "int" })
  versionNumber!: number;

  @Column({ name: "status", type: "varchar", length: 30 })
  status!: WorkflowVersionStatus;

  @Column({ name: "allow_override", type: Boolean })
  allowOverride!: boolean;

  @Column({ name: "published_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  publishedAt?: Date | null;

  @Column({ name: "published_by", type: "varchar", length: 36, nullable: true })
  publishedBy?: string | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
