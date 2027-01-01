import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

export type BusinessCalendarStatus = "active" | "inactive";

/**
 * Phase 2 PRD — a named business-hours calendar (working days/hours +
 * holidays) an `SlaPolicyVersion` can reference for "business hours" SLA
 * calculation (development plan §1.5's `BusinessHoursCalculator` reads
 * this + its `BusinessCalendarHours`/`BusinessCalendarHoliday` children,
 * pure TypeScript, no DB-side calculation per this codebase's
 * no-stored-procedures rule). CRUD for this table is Sprint 20 — Sprint 19
 * only creates the schema and seeds one default calendar (see
 * `seeds/seedSlaDefaults.ts`) so SLA Policy creation has something to
 * reference in the meantime.
 *
 * `isDefault` marks the one calendar `SlaPolicyVersion.businessCalendar`
 * falls back to when a policy doesn't pick one explicitly — enforced in
 * application code (Sprint 20/21), not a DB constraint, for the same
 * "only one of these is portable to guarantee across all three engines
 * without a partial-unique-index feature MSSQL lacks" reasoning as
 * `Category`'s scoped uniqueness.
 */
@Entity("business_calendars")
export class BusinessCalendar extends UuidEntity {
  @Column({ unique: true })
  name!: string;

  @Column({ type: "varchar", nullable: true })
  description?: string | null;

  /** IANA timezone name (e.g. "America/New_York") — business-hours math is always done in this timezone, never the server's or a ticket's own timezone. */
  @Column()
  timezone!: string;

  @Column({ name: "is_default", default: false })
  isDefault!: boolean;

  @Column({ default: "active" })
  status!: BusinessCalendarStatus;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
