import { Column, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

@Entity("priority_matrices")
export class PriorityMatrix extends UuidEntity {
  @Column({ name: "customer_id", type: "varchar", length: 36, nullable: true })
  customerId?: string | null;

  @Column({ name: "enabled", type: Boolean })
  enabled!: boolean;

  @Column({ name: "mapping_json", type: "text", nullable: true })
  mappingJson?: string | null;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
