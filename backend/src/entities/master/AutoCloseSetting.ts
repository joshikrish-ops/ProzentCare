import { Column, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

@Entity("auto_close_settings")
export class AutoCloseSetting extends UuidEntity {
  @Column({ name: "customer_id", type: "varchar", length: 36, nullable: true })
  customerId?: string | null;

  @Column({ name: "enabled", type: Boolean })
  enabled!: boolean;

  @Column({ name: "days", type: "int" })
  days!: number;

  @Column({ name: "enabled_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  enabledAt?: Date | null;

  @Column({ name: "updated_by", type: "varchar", length: 36, nullable: true })
  updatedBy?: string | null;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
