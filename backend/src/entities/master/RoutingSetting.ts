import { Column, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

@Entity("routing_settings")
export class RoutingSetting extends UuidEntity {
  @Column({ name: "fallback_group_id", type: "varchar", length: 36, nullable: true })
  fallbackGroupId?: string | null;

  @Column({ name: "manager_user_id", type: "varchar", length: 36, nullable: true })
  managerUserId?: string | null;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
