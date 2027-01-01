import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, Unique } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { BusinessCalendar } from "./BusinessCalendar";

/**
 * Phase 2 PRD — one working-hours row per day-of-week (0 = Sunday, per
 * JavaScript's own `Date.getDay()` convention, so the future
 * `BusinessHoursCalculator` needs no translation table) for a
 * `BusinessCalendar`. `startTime`/`endTime` are `varchar(5)` "HH:mm"
 * strings rather than a native TIME column — this project has no
 * portable native TIME type across all three engines any more than it has
 * a portable native DATE type (see `UuidEntity.ts`'s and
 * `Ticket.customerReference`'s reasoning for the same string-over-native
 * choice), and a calendar's own hours are always interpreted against its
 * `timezone`, never a column type's own semantics.
 *
 * `isWorkingDay: false` lets a day be marked closed without needing a
 * separate "day off" table — a calendar has exactly 7 of these rows
 * (`@Unique` enforces one per day), covering every day whether it's
 * worked or not.
 */
@Entity("business_calendar_hours")
@Unique(["businessCalendar", "dayOfWeek"])
export class BusinessCalendarHours extends UuidEntity {
  @ManyToOne(() => BusinessCalendar, { onDelete: "CASCADE" })
  @JoinColumn({ name: "business_calendar_id" })
  businessCalendar!: BusinessCalendar;

  /** 0 (Sunday) - 6 (Saturday). */
  @Column({ name: "day_of_week", type: "int" })
  dayOfWeek!: number;

  @Column({ name: "is_working_day", default: true })
  isWorkingDay!: boolean;

  @Column({ name: "start_time", type: "varchar", length: 5 })
  startTime!: string;

  @Column({ name: "end_time", type: "varchar", length: 5 })
  endTime!: string;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @Column({ name: "break_start_time", type: "varchar", nullable: true })
  breakStartTime?: string | null;

  @Column({ name: "break_end_time", type: "varchar", nullable: true })
  breakEndTime?: string | null;
}
