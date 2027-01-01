import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type WorkflowStatus = "inactive" | "active" | "archived";

@Entity("workflows")
export class Workflow extends UuidEntity {
  @Column({ name: "workflow_code", type: "varchar", length: 50 })
  workflowCode!: string;

  @Column({ name: "workflow_name", type: "varchar" })
  workflowName!: string;

  @Column({ name: "description", type: "varchar", length: 500, nullable: true })
  description?: string | null;

  @Column({ name: "is_global_default", type: Boolean })
  isGlobalDefault!: boolean;

  @Column({ name: "customer_id", type: "varchar", length: 36, nullable: true })
  customerId?: string | null;

  @Column({ name: "application_id", type: "varchar", length: 36, nullable: true })
  applicationId?: string | null;

  @Column({ name: "application_module_id", type: "varchar", length: 36, nullable: true })
  applicationModuleId?: string | null;

  @Column({ name: "ticket_type_id", type: "varchar", length: 36, nullable: true })
  ticketTypeId?: string | null;

  @Column({ name: "category_id", type: "varchar", length: 36, nullable: true })
  categoryId?: string | null;

  @Column({ name: "priority_id", type: "varchar", length: 36, nullable: true })
  priorityId?: string | null;

  @Column({ name: "severity_id", type: "varchar", length: 36, nullable: true })
  severityId?: string | null;

  @Column({ name: "status", type: "varchar", length: 30 })
  status!: WorkflowStatus;

  @Column({ name: "active_version_id", type: "varchar", length: 36, nullable: true })
  activeVersionId?: string | null;

  @Column({ name: "created_by", type: "varchar", length: 36, nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;

  @Column({ name: "updated_by", type: "varchar", length: 36, nullable: true })
  updatedBy?: string | null;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
