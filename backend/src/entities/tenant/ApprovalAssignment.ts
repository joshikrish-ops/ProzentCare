import { Column, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

export type ApproverKind = "vendor" | "tenant";
export type AssignmentStatus = "PENDING" | "DECIDED" | "SKIPPED";

@Entity("approval_assignments")
export class ApprovalAssignment extends UuidEntity {
  @Column({ name: "approval_id", type: "varchar", length: 36 })
  approvalId!: string;

  @Column({ name: "step_order", type: "int" })
  stepOrder!: number;

  @Column({ name: "step_name", type: "varchar", length: 200 })
  stepName!: string;

  @Column({ name: "approver_id", type: "varchar", length: 36 })
  approverId!: string;

  @Column({ name: "approver_kind", type: "varchar", length: 30 })
  approverKind!: ApproverKind;

  @Column({ name: "approver_name", type: "varchar" })
  approverName!: string;

  @Column({ name: "min_approvals", type: "int" })
  minApprovals!: number;

  @Column({ name: "status", type: "varchar", length: 30 })
  status!: AssignmentStatus;
}
