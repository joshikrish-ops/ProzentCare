import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

export type PriorityStatus = "active" | "inactive";

/**
 * PRD §11/§36 `priorities`. Seeded P1 Critical / P2 High / P3 Medium / P4
 * Low (§11) — "Priority must be configurable." `level` is a plain integer
 * or ordering/severity-ranking in later sprints' dashboards/SLA rules; it
 * carries no other meaning here.
 */
@Entity("priorities")
export class Priority extends UuidEntity {
  @Column()
  name!: string;

  @Index({ unique: true })
  @Column()
  code!: string;

  @Column({ type: "varchar", nullable: true })
  description?: string | null;

  @Column()
  level!: number;

  @Column({ default: "active" })
  status!: PriorityStatus;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
