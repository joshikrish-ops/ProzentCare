import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

export type SeverityStatus = "active" | "inactive";

/**
 * PRD §12/§36 `severities`. Seeded S1 Critical / S2 High / S3 Medium / S4
 * Low / S5 Cosmetic (§12) — "Severity must be configurable." Same shape as
 * Priority (see that entity's doc comment) — kept as its own table/entity
 * rather than merged, since Priority and Severity are independent ticket
 * dimensions in the PRD, not variants of one concept.
 */
@Entity("severities")
export class Severity extends UuidEntity {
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
  status!: SeverityStatus;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
