import { Column, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

export const STATE_TYPES = ["INITIAL", "STANDARD", "WAITING", "RESOLUTION", "CLOSED", "CANCELLED"] as const;
export type WorkflowStateType = (typeof STATE_TYPES)[number];

@Entity("workflow_states")
export class WorkflowState extends UuidEntity {
  @Column({ name: "workflow_version_id", type: "varchar", length: 36 })
  workflowVersionId!: string;

  @Column({ name: "status_id", type: "varchar", length: 36 })
  statusId!: string;

  @Column({ name: "state_key", type: "varchar", length: 50 })
  stateKey!: string;

  @Column({ name: "description", type: "varchar", length: 500, nullable: true })
  description?: string | null;

  @Column({ name: "state_type", type: "varchar", length: 30 })
  stateType!: WorkflowStateType;

  @Column({ name: "is_initial", type: Boolean })
  isInitial!: boolean;

  @Column({ name: "is_terminal", type: Boolean })
  isTerminal!: boolean;

  @Column({ name: "is_customer_visible", type: Boolean })
  isCustomerVisible!: boolean;

  @Column({ name: "response_sla_pause_override", type: Boolean, nullable: true })
  responseSlaPauseOverride?: boolean | null;

  @Column({ name: "resolution_sla_pause_override", type: Boolean, nullable: true })
  resolutionSlaPauseOverride?: boolean | null;

  @Column({ name: "display_order", type: "int" })
  displayOrder!: number;
}
