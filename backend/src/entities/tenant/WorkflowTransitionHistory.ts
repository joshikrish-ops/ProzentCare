import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type TriggerSource = "USER" | "CUSTOMER" | "CUSTOMER_REPLY" | "ASSIGNMENT" | "AUTO_CLOSE" | "RULE" | "APPROVAL" | "OVERRIDE";
export type TransitionResult = "SUCCESS" | "REJECTED";

@Entity("workflow_transition_history")
export class WorkflowTransitionHistory extends UuidEntity {
  @Column({ name: "workflow_instance_id", type: "varchar", length: 36 })
  workflowInstanceId!: string;

  @Column({ name: "ticket_id", type: "varchar", length: 36 })
  ticketId!: string;

  @Column({ name: "transition_id", type: "varchar", length: 36, nullable: true })
  transitionId?: string | null;

  @Column({ name: "from_status_id", type: "varchar", length: 36, nullable: true })
  fromStatusId?: string | null;

  @Column({ name: "to_status_id", type: "varchar", length: 36, nullable: true })
  toStatusId?: string | null;

  @Column({ name: "actor_id", type: "varchar", length: 36, nullable: true })
  actorId?: string | null;

  @Column({ name: "actor_name", type: "varchar", nullable: true })
  actorName?: string | null;

  @Column({ name: "trigger_source", type: "varchar", length: 30 })
  triggerSource!: TriggerSource;

  @Column({ name: "reason", type: "varchar", length: 500, nullable: true })
  reason?: string | null;

  @Column({ name: "result", type: "varchar", length: 30 })
  result!: TransitionResult;

  @Column({ name: "detail", type: "varchar", length: 500, nullable: true })
  detail?: string | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
