import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { SupportLevel } from "./SupportLevel";
import { RESTRICT_ON_DELETE } from "../common/columnTypes";

export type SupportGroupStatus = "active" | "inactive";

/**
 * Phase 2 PRD — a named team of vendor `User`s (Support Manager/Engineer
 * accounts) working at one support tier, e.g. "L2 Networking Team". Both
 * `SupportGroup` and `SupportLevel` live in the master store (development
 * plan §1.1: cross-customer configuration, not per-ticket data), so this is
 * a real same-store relation, unlike the plain-UUID cross-store references
 * `Ticket`/`TicketEscalation` use to point at it from the tenant stores.
 *
 * `supportLevel` is required and `RESTRICT_ON_DELETE` (not `SET NULL`,
 * unlike `Category.application`): a support level with live groups still
 * assigned to it can't be silently orphaned — an admin must reassign or
 * delete those groups first, mirroring `User.role`'s own
 * `RESTRICT_ON_DELETE` treatment of Role for the same "don't leave a
 * dangling reference on a deeper, harder-to-notice table" reason.
 */
@Entity("support_groups")
export class SupportGroup extends UuidEntity {
  @Column({ unique: true })
  name!: string;

  @Column({ type: "varchar", nullable: true })
  description?: string | null;

  @ManyToOne(() => SupportLevel, { onDelete: RESTRICT_ON_DELETE })
  @JoinColumn({ name: "support_level_id" })
  supportLevel!: SupportLevel;

  @Column({ default: "active" })
  status!: SupportGroupStatus;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
