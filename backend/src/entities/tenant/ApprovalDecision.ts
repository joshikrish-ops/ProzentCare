import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type DecisionType = "APPROVED" | "REJECTED" | "CHANGES_REQUESTED";

@Entity("approval_decisions")
export class ApprovalDecision extends UuidEntity {
  @Column({ name: "approval_id", type: "varchar", length: 36 })
  approvalId!: string;

  @Column({ name: "assignment_id", type: "varchar", length: 36 })
  assignmentId!: string;

  @Column({ name: "decided_by", type: "varchar", length: 36 })
  decidedBy!: string;

  @Column({ name: "decided_by_name", type: "varchar" })
  decidedByName!: string;

  @Column({ name: "on_behalf_of", type: "varchar", length: 36, nullable: true })
  onBehalfOf?: string | null;

  @Column({ name: "decision", type: "varchar", length: 30 })
  decision!: DecisionType;

  @Column({ name: "comment", type: "varchar", length: 1000, nullable: true })
  comment?: string | null;

  @CreateDateColumn({ name: "decided_at", precision: FINE_DATETIME_PRECISION })
  decidedAt!: Date;
}
