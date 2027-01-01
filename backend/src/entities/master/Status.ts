import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

export type StatusEnabledState = "active" | "inactive";

/**
 * PRD §14/§36 `statuses`. Seeded with the default workflow (New -> Open ->
 * Assigned -> In Progress -> Resolved -> Closed) plus the extra
 * configurable statuses PRD §14 names (Pending Customer, Pending Vendor,
 * Reopened, Rejected, Duplicate, Cancelled).
 *
 * `isInitial` / `isResolved` / `isClosed` are the flags the development
 * plan's §4 future-proofing table calls out as the hook Phase 2's SLA
 * engine and Phase 3's workflow designer need: code must key logic off
 * these flags, never off a hardcoded status name, so a customer renaming
 * or adding statuses later doesn't break anything downstream.
 *
 * Note the two different "status" concepts living side by side here, both
 * taken directly from the PRD's own table definition: `status` (this
 * entity's own active/inactive toggle, like every other reference table)
 * versus `isClosed`/`isResolved` (workflow semantics of what this status
 * *represents* on a ticket). They are not the same thing — a status
 * definition can be deactivated (hidden from new selection) while
 * `isClosed` still describes what it meant while it was active.
 */
@Entity("statuses")
export class Status extends UuidEntity {
  @Column()
  name!: string;

  @Index({ unique: true })
  @Column()
  code!: string;

  @Column({ type: "varchar", nullable: true })
  description?: string | null;

  @Column({ name: "is_initial", default: false })
  isInitial!: boolean;

  @Column({ name: "is_resolved", default: false })
  isResolved!: boolean;

  @Column({ name: "is_closed", default: false })
  isClosed!: boolean;

  /**
   * Sprint 22 (SLA Lifecycle, development plan §1.3) — the flag `Status`
   * was missing for the SLA engine's pause/resume feature: which statuses
   * freeze a ticket's SLA clock (e.g. "Pending Customer"). Same
   * future-proofing convention as `isInitial`/`isResolved`/`isClosed` right
   * above — `tickets.service.ts`'s `changeStatus()` keys off this flag,
   * never a hardcoded status code, so an admin can mark any status (custom
   * or seeded) as pause-worthy. Moving OFF a `pausesSla` status resumes the
   * clock; moving between two `pausesSla` statuses leaves it paused (no new
   * pause interval is opened).
   */
  @Column({ name: "pauses_sla", default: false })
  pausesSla!: boolean;
  @Column({ name: "pauses_response_sla", default: false })
  pausesResponseSla!: boolean;

  @Column({ default: "active" })
  status!: StatusEnabledState;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
