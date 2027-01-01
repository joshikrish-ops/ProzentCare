import { Column, CreateDateColumn, Entity } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, FINE_DATETIME_PRECISION } from "../common/columnTypes";

@Entity("ticket_form_versions")
export class TicketFormVersion extends UuidEntity {
  @Column({ name: "form_id", type: "varchar", length: 36 })
  formId!: string;

  @Column({ name: "version_number", type: "int" })
  versionNumber!: number;

  @Column({ name: "definition_json", type: "text", nullable: true })
  definitionJson?: string | null;

  @Column({ name: "published_at", type: DATETIME_COLUMN_TYPE, precision: FINE_DATETIME_PRECISION, nullable: true })
  publishedAt?: Date | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;
}
