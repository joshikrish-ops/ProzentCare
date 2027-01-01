import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, Unique } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { BusinessCalendar } from "./BusinessCalendar";

/**
 * Phase 2 PRD — a non-working date for a `BusinessCalendar`. `date` is a
 * `varchar(10)` "YYYY-MM-DD" string, not a native DATE column, for the
 * same cross-engine portability reasoning as
 * `BusinessCalendarHours.startTime`/`endTime` — the future
 * `BusinessHoursCalculator` compares this against a calendar date
 * computed in the calendar's own `timezone`, never against a DB-native
 * date type's own semantics.
 */
@Entity("business_calendar_holidays")
@Unique(["businessCalendar", "date"])
export class BusinessCalendarHoliday extends UuidEntity {
  @ManyToOne(() => BusinessCalendar, { onDelete: "CASCADE" })
  @JoinColumn({ name: "business_calendar_id" })
  businessCalendar!: BusinessCalendar;

  /** "YYYY-MM-DD" */
  @Column({ type: "varchar", length: 10 })
  date!: string;

  @Column()
  name!: string;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @Column({ name: "start_time", type: "varchar", nullable: true })
  startTime?: string | null;

  @Column({ name: "end_time", type: "varchar", nullable: true })
  endTime?: string | null;
}
