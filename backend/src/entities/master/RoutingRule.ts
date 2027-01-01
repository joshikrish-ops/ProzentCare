import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type RoutingStrategy = "group" | "specific" | "least_loaded";

@Entity("routing_rules")
export class RoutingRule extends UuidEntity {
  @Column({ name: "name", type: "varchar", length: 200 })
  name!: string;

  @Column({ name: "priority_order", type: "int" })
  priorityOrder!: number;

  @Column({ name: "is_active", type: Boolean })
  isActive!: boolean;

  @Column({ name: "effective_from", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  effectiveFrom?: Date | null;

  @Column({ name: "effective_to", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  effectiveTo?: Date | null;

  @Column({ name: "stop_processing", type: Boolean })
  stopProcessing!: boolean;

  @Column({ name: "trigger_events", type: "varchar", length: 100, nullable: true })
  triggerEvents?: string | null;

  @Column({ name: "conditions_json", type: "text", nullable: true })
  conditionsJson?: string | null;

  @Column({ name: "business_calendar_id", type: "varchar", length: 36, nullable: true })
  businessCalendarId?: string | null;

  @Column({ name: "support_group_id", type: "varchar", length: 36, nullable: true })
  supportGroupId?: string | null;

  @Column({ name: "assignee_id", type: "varchar", length: 36, nullable: true })
  assigneeId?: string | null;

  @Column({ name: "strategy", type: "varchar", length: 30 })
  strategy!: RoutingStrategy;

  @Column({ name: "routing_reason", type: "varchar", nullable: true })
  routingReason?: string | null;

  @Column({ name: "notify", type: Boolean })
  notify!: boolean;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
