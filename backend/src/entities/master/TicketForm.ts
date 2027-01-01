import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { FINE_DATETIME_PRECISION } from "../common/columnTypes";

export type FormContext = "CREATE" | "UPDATE" | "TRANSITION" | "CLOSURE";
export type FormStatus = "draft" | "active" | "inactive";

@Entity("ticket_forms")
export class TicketForm extends UuidEntity {
  @Column({ name: "name", type: "varchar", length: 200 })
  name!: string;

  @Column({ name: "code", type: "varchar", length: 60 })
  code!: string;

  @Column({ name: "description", type: "varchar", length: 500, nullable: true })
  description?: string | null;

  @Column({ name: "context", type: "varchar", length: 30 })
  context!: FormContext;

  @Column({ name: "customer_id", type: "varchar", length: 36, nullable: true })
  customerId?: string | null;

  @Column({ name: "application_id", type: "varchar", length: 36, nullable: true })
  applicationId?: string | null;

  @Column({ name: "ticket_type_id", type: "varchar", length: 36, nullable: true })
  ticketTypeId?: string | null;

  @Column({ name: "category_id", type: "varchar", length: 36, nullable: true })
  categoryId?: string | null;

  @Column({ name: "status", type: "varchar", length: 30 })
  status!: FormStatus;

  @Column({ name: "active_version_id", type: "varchar", length: 36, nullable: true })
  activeVersionId?: string | null;

  @CreateDateColumn({ name: "created_at", precision: FINE_DATETIME_PRECISION })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at", precision: FINE_DATETIME_PRECISION })
  updatedAt!: Date;
}
