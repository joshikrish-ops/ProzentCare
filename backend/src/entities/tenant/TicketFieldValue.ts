import { Column, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

@Entity("ticket_field_values")
export class TicketFieldValue extends UuidEntity {
  @Column({ name: "ticket_id", type: "varchar", length: 36 })
  ticketId!: string;

  @Column({ name: "field_code", type: "varchar", length: 60 })
  fieldCode!: string;

  @Column({ name: "value_json", type: "text", nullable: true })
  valueJson?: string | null;

  @Column({ name: "form_version_id", type: "varchar", length: 36, nullable: true })
  formVersionId?: string | null;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
