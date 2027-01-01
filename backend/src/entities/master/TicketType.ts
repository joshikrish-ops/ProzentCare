import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

export type TicketTypeStatus = "active" | "inactive";

/**
 * PRD §10/§36 `ticket_types`. Seeded with Defect/Incident/Service Request/
 * Enhancement/Question (§10) — "Administrators can add additional ticket
 * types," so this table is otherwise unopinionated, same as Role. No
 * `code` column — PRD's own table definition for this one doesn't have
 * one (unlike priorities/severities/statuses, which do), so uniqueness is
 * enforced on `name` instead.
 */
@Entity("ticket_types")
export class TicketType extends UuidEntity {
  @Index({ unique: true })
  @Column()
  name!: string;

  @Column({ type: "varchar", nullable: true })
  description?: string | null;

  @Column({ default: "active" })
  status!: TicketTypeStatus;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
