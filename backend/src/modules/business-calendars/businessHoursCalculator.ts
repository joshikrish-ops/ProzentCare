/**
 * Phase 2 PRD — the `BusinessHoursCalculator` the development plan's §1.5
 * schedules for Sprint 20: given a `BusinessCalendar`'s working days/hours
 * and holidays, add N minutes of *business* time to a start instant and
 * get back the due-date instant. Pure TypeScript, no DB access — same
 * "engine-sensitive/portable logic lives in application code" discipline
 * as `dashboards.service.ts`'s in-JS aggregation (§1.9) — and no calendar
 * math library dependency either (this project has never added a date/tz
 * package; every other date computation so far has been hand-rolled native
 * `Date`/`Intl`, and this follows that precedent rather than introducing
 * the first new one).
 *
 * Not wired into ticket creation yet — that's Sprint 21's SLA Engine
 * (`SlaPolicyResolver` calling `addBusinessMinutes` for `calculationMode:
 * "business_hours"` policies, and skipping this module entirely for
 * "24x7" policies, which just add raw minutes). This file is the
 * calculator only, built and unit-tested standalone per the plan's own
 * sequencing.
 *
 * KNOWN LIMITATION, stated plainly rather than silently handled: the
 * IANA-timezone conversion below resolves the DST "spring forward" gap and
 * "fall back" overlap by taking whichever UTC offset a two-pass
 * `Intl.DateTimeFormat` lookup lands on, rather than implementing the full
 * spec for ambiguous/non-existent local times. For a calendar in a
 * DST-observing zone, a due-date that lands in the ~1-hour transition
 * window on the transition day itself can be off by up to an hour. A
 * calendar using "UTC" (this project's own seeded default) or any
 * fixed-offset zone is unaffected. Acceptable for Sprint 20's scope; worth
 * revisiting if Sprint 21 usage shows this matters in practice.
 */

export interface BusinessCalendarDayHours {
  /** 0 (Sunday) - 6 (Saturday), matching `BusinessCalendarHours.dayOfWeek` / JS `Date.getUTCDay()`. */
  dayOfWeek: number;
  isWorkingDay: boolean;
  /** "HH:mm", matching `BusinessCalendarHours.startTime`. */
  startTime: string;
  /** "HH:mm", matching `BusinessCalendarHours.endTime`. */
  endTime: string;
  /** An optional break splits the day into two working periods. */
  breakStartTime?: string | null;
  breakEndTime?: string | null;
}

/** A holiday with times removes only that part of the day; one without removes all of it. */
export interface BusinessCalendarPartialHoliday {
  date: string;
  startTime: string;
  endTime: string;
}

export interface BusinessCalendarConfig {
  /** IANA timezone name, e.g. "America/New_York" or "UTC". */
  timezone: string;
  /** Expected to have exactly one row per day-of-week (0-6), matching the DB's `@Unique(["businessCalendar", "dayOfWeek"])` constraint. */
  hours: BusinessCalendarDayHours[];
  /** "YYYY-MM-DD" strings, matching `BusinessCalendarHoliday.date`. */
  holidays: string[];
  partialHolidays?: BusinessCalendarPartialHoliday[];
}

/** Guards against an infinite loop when a calendar has zero working days (e.g. every day marked non-working, or a pathologically short holiday-free window doesn't exist) — see `NoWorkingTimeError` below. */
const MAX_DAYS_TO_SCAN = 3660; // ~10 years

export class NoWorkingTimeError extends Error {
  constructor() {
    super("This calendar has no working hours defined — every day is either a non-working day or a holiday, or every working day's start/end time is empty.");
    this.name = "NoWorkingTimeError";
  }
}

interface LocalParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function localPartsInZone(instant: Date, timeZone: string): LocalParts {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const map: Record<string, string> = {};
  for (const part of dtf.formatToParts(instant)) {
    if (part.type !== "literal") map[part.type] = part.value;
  }
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
  };
}

/** The zone's offset (minutes, zone-time minus UTC) at the given real instant. */
function offsetMinutesAt(instant: Date, timeZone: string): number {
  const p = localPartsInZone(instant, timeZone);
  const asUtcMs = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return (asUtcMs - instant.getTime()) / 60000;
}

/** Inverse of `localPartsInZone`: the real UTC instant for a given wall-clock time in `timeZone`. Two-pass offset lookup (standard technique for this without a tz library) to handle most DST transitions — see the module-level doc comment for the known edge-case limitation. */
function zonedTimeToInstant(year: number, month: number, day: number, hour: number, minute: number, timeZone: string): Date {
  const naiveUtcMs = Date.UTC(year, month - 1, day, hour, minute, 0);
  const offset1 = offsetMinutesAt(new Date(naiveUtcMs), timeZone);
  const guess1Ms = naiveUtcMs - offset1 * 60000;
  const offset2 = offsetMinutesAt(new Date(guess1Ms), timeZone);
  const finalMs = offset2 === offset1 ? guess1Ms : naiveUtcMs - offset2 * 60000;
  return new Date(finalMs);
}

function dayOfWeekFor(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function dateKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function addCalendarDays(year: number, month: number, day: number, delta: number): { year: number; month: number; day: number } {
  const d = new Date(Date.UTC(year, month - 1, day));
  d.setUTCDate(d.getUTCDate() + delta);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

function parseHHmm(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

interface Period {
  start: number;
  end: number;
}

function subtract(periods: Period[], cut: Period): Period[] {
  return periods.flatMap((p) => {
    if (cut.end <= p.start || cut.start >= p.end) return [p];
    const parts: Period[] = [];
    if (cut.start > p.start) parts.push({ start: p.start, end: cut.start });
    if (cut.end < p.end) parts.push({ start: cut.end, end: p.end });
    return parts;
  });
}

/** The day's working periods in local minutes-of-day, after breaks and holidays. */
function periodsFor(calendar: BusinessCalendarConfig, year: number, month: number, day: number): Period[] {
  const key = dateKey(year, month, day);
  if (calendar.holidays.includes(key)) return [];
  const dow = dayOfWeekFor(year, month, day);
  const cfg = calendar.hours.find((h) => h.dayOfWeek === dow);
  if (!cfg || !cfg.isWorkingDay) return [];
  const start = parseHHmm(cfg.startTime);
  const end = parseHHmm(cfg.endTime);
  if (!(start < end)) return [];

  let periods: Period[] = [{ start, end }];
  if (cfg.breakStartTime && cfg.breakEndTime) {
    periods = subtract(periods, { start: parseHHmm(cfg.breakStartTime), end: parseHHmm(cfg.breakEndTime) });
  }
  for (const holiday of calendar.partialHolidays ?? []) {
    if (holiday.date === key) periods = subtract(periods, { start: parseHHmm(holiday.startTime), end: parseHHmm(holiday.endTime) });
  }
  return periods;
}

export const businessHoursCalculator = {
  /** Adds working minutes to `start`, skipping breaks, non-working days and holidays. */
  addBusinessMinutes(start: Date, minutes: number, calendar: BusinessCalendarConfig): Date {
    if (minutes < 0) throw new RangeError("minutes must be >= 0");

    const initial = localPartsInZone(start, calendar.timezone);
    let { year, month, day } = initial;
    let minuteOfDay = initial.hour * 60 + initial.minute;
    let remaining = minutes;

    for (let daysScanned = 0; daysScanned <= MAX_DAYS_TO_SCAN; daysScanned++) {
      for (const period of periodsFor(calendar, year, month, day)) {
        const from = Math.max(minuteOfDay, period.start);
        if (from >= period.end) continue;
        const available = period.end - from;
        if (remaining <= available) {
          const final = from + remaining;
          return zonedTimeToInstant(year, month, day, Math.floor(final / 60), final % 60, calendar.timezone);
        }
        remaining -= available;
      }
      ({ year, month, day } = addCalendarDays(year, month, day, 1));
      minuteOfDay = 0;
    }

    throw new NoWorkingTimeError();
  },

  /** Working minutes between two instants; 0 when `end` is not after `start`. */
  businessMinutesBetween(start: Date, end: Date, calendar: BusinessCalendarConfig): number {
    if (end <= start) return 0;
    const first = localPartsInZone(start, calendar.timezone);
    const last = localPartsInZone(end, calendar.timezone);
    const firstKey = dateKey(first.year, first.month, first.day);
    const lastKey = dateKey(last.year, last.month, last.day);
    let { year, month, day } = first;
    let total = 0;

    for (let daysScanned = 0; daysScanned <= MAX_DAYS_TO_SCAN; daysScanned++) {
      const key = dateKey(year, month, day);
      for (const period of periodsFor(calendar, year, month, day)) {
        const from = key === firstKey ? Math.max(period.start, first.hour * 60 + first.minute) : period.start;
        const to = key === lastKey ? Math.min(period.end, last.hour * 60 + last.minute) : period.end;
        if (to > from) total += to - from;
      }
      if (key === lastKey) break;
      ({ year, month, day } = addCalendarDays(year, month, day, 1));
    }
    return total;
  },

  isWithinBusinessHours(at: Date, calendar: BusinessCalendarConfig): boolean {
    const { year, month, day, hour, minute } = localPartsInZone(at, calendar.timezone);
    const minuteOfDay = hour * 60 + minute;
    return periodsFor(calendar, year, month, day).some((p) => minuteOfDay >= p.start && minuteOfDay < p.end);
  },
};
