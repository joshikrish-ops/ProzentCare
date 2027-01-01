import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

@Entity("business_rules")
export class BusinessRule extends UuidEntity {
  @Column({ name: "name", type: "varchar", length: 200 })
  name!: string;

  @Column({ name: "description", type: "varchar", length: 500, nullable: true })
  description?: string | null;

  @Column({ name: "trigger_event", type: "varchar", length: 40 })
  triggerEvent!: string;

  @Column({ name: "customer_id", type: "varchar", length: 36, nullable: true })
  customerId?: string | null;

  @Column({ name: "application_id", type: "varchar", length: 36, nullable: true })
  applicationId?: string | null;

  @Column({ name: "conditions_json", type: "text", nullable: true })
  conditionsJson?: string | null;

  @Column({ name: "actions_json", type: "text", nullable: true })
  actionsJson?: string | null;

  @Column({ name: "priority_order", type: "int" })
  priorityOrder!: number;

  @Column({ name: "stop_processing", type: Boolean })
  stopProcessing!: boolean;

  @Column({ name: "effective_from", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  effectiveFrom?: Date | null;

  @Column({ name: "effective_to", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  effectiveTo?: Date | null;

  @Column({ name: "is_active", type: Boolean })
  isActive!: boolean;

  @Column({ name: "version_number", type: "int" })
  versionNumber!: number;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
