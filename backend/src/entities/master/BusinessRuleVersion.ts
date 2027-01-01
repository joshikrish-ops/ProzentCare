import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

@Entity("business_rule_versions")
export class BusinessRuleVersion extends UuidEntity {
  @Column({ name: "rule_id", type: "varchar", length: 36 })
  ruleId!: string;

  @Column({ name: "version_number", type: "int" })
  versionNumber!: number;

  @Column({ name: "snapshot_json", type: "text", nullable: true })
  snapshotJson?: string | null;

  @Column({ name: "created_by", type: "varchar", length: 36 })
  createdBy!: string;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
