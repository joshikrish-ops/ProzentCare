import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

@Entity("approval_delegations")
export class ApprovalDelegation extends UuidEntity {
  @Column({ name: "from_user_id", type: "varchar", length: 36 })
  fromUserId!: string;

  @Column({ name: "to_user_id", type: "varchar", length: 36 })
  toUserId!: string;

  @Column({ name: "starts_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  startsAt?: Date | null;

  @Column({ name: "ends_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  endsAt?: Date | null;

  @Column({ name: "reason", type: "varchar", length: 500 })
  reason!: string;

  @Column({ name: "created_by", type: "varchar", length: 36 })
  createdBy!: string;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
