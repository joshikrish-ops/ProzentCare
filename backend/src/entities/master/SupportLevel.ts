import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

export type SupportLevelStatus = "active" | "inactive";

/**
 * Phase 2 PRD — L1/L2/L3 support tiers (§ "Escalation Management"). Built on
 * the same reference-data shape as `Priority`/`Severity` (name/code/level/
 * status), and in fact reuses `modules/config/referenceData.ts`'s generic
 * factory rather than getting a bespoke module — see
 * `modules/support-levels/support-levels.module.ts`. Seeded with L1/L2/L3
 * (development plan §2 Sprint 19) but otherwise unopinionated: an admin can
 * rename or add a fourth tier later, same as every other reference table.
 *
 * `level` orders the tiers for escalation ("escalate to the next level up")
 * the same way `Priority.level`/`Severity.level` order those tables — pure
 * ordering data, no other meaning.
 */
@Entity("support_levels")
export class SupportLevel extends UuidEntity {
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
  status!: SupportLevelStatus;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
