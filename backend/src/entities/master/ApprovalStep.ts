import { Column, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

export type ApproverType = "user" | "role" | "group" | "customer";

@Entity("approval_steps")
export class ApprovalStep extends UuidEntity {
  @Column({ name: "definition_id", type: "varchar", length: 36 })
  definitionId!: string;

  @Column({ name: "step_order", type: "int" })
  stepOrder!: number;

  @Column({ name: "name", type: "varchar", length: 200 })
  name!: string;

  @Column({ name: "approver_type", type: "varchar", length: 30 })
  approverType!: ApproverType;

  @Column({ name: "approver_id", type: "varchar", length: 36, nullable: true })
  approverId?: string | null;

  @Column({ name: "min_approvals", type: "int" })
  minApprovals!: number;
}
