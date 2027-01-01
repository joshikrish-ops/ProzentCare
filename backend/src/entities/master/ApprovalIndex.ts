import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

@Entity("approval_index")
export class ApprovalIndex extends UuidEntity {
  @Column({ name: "customer_id", type: "varchar", length: 36 })
  customerId!: string;

  @Column({ name: "approval_id", type: "varchar", length: 36 })
  approvalId!: string;

  @Column({ name: "subject_type", type: "varchar", length: 30 })
  subjectType!: string;

  @Column({ name: "subject_id", type: "varchar", length: 36 })
  subjectId!: string;

  @Column({ name: "subject_label", type: "varchar" })
  subjectLabel!: string;

  @Column({ name: "approver_user_id", type: "varchar", length: 36 })
  approverUserId!: string;

  @Column({ name: "approval_name", type: "varchar", length: 200 })
  approvalName!: string;

  @Column({ name: "status", type: "varchar", length: 30 })
  status!: string;

  @Column({ name: "due_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  dueAt?: Date | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
