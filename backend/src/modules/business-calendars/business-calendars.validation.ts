import { z } from "zod";

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const YYYYMMDD = /^\d{4}-\d{2}-\d{2}$/;

/** Native validation for an IANA timezone name — `Intl.DateTimeFormat` throws `RangeError` for an unknown zone, so this needs no timezone-name library/list of its own (same "no new dependency" discipline as `businessHoursCalculator.ts` itself). */
function isValidTimeZone(value: string): boolean {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: value });
    return true;
  } catch {
    return false;
  }
}
const timezoneSchema = z.string().min(1).refine(isValidTimeZone, { message: "Unknown IANA timezone name" });

export const createBusinessCalendarSchema = z.object({
  body: z.object({
    name: z.string().min(1, "Name is required").max(150),
    description: z.string().max(500).optional(),
    timezone: timezoneSchema,
    isDefault: z.boolean().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

export const updateBusinessCalendarSchema = z.object({
  body: z.object({
    name: z.string().min(1, "Name is required").max(150).optional(),
    description: z.string().max(500).optional(),
    timezone: timezoneSchema.optional(),
    isDefault: z.boolean().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

const hoursRowSchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  isWorkingDay: z.boolean(),
  startTime: z.string().regex(HHMM, "Expected HH:mm"),
  endTime: z.string().regex(HHMM, "Expected HH:mm"),
  breakStartTime: z.string().regex(HHMM, "Expected HH:mm").nullable().optional(),
  breakEndTime: z.string().regex(HHMM, "Expected HH:mm").nullable().optional(),
});

/** `PUT /business-calendars/:id/hours` replaces the whole week at once — exactly 7 rows, one per day-of-week, matching the DB's own `@Unique(["businessCalendar", "dayOfWeek"])` shape. A working day's start must be before its end; a non-working day's times are stored but ignored by the calculator, so no ordering constraint is enforced on those. */
export const replaceBusinessCalendarHoursSchema = z.object({
  body: z
    .object({
      hours: z
        .array(hoursRowSchema)
        .length(7, "Expected exactly 7 rows, one per day of week")
        .refine((rows) => new Set(rows.map((r) => r.dayOfWeek)).size === 7, {
          message: "Each day of week (0-6) must appear exactly once",
        })
        .refine((rows) => rows.every((r) => !r.isWorkingDay || r.startTime < r.endTime), {
          message: "A working day's start time must be before its end time",
        })
        .refine((rows) => rows.every((r) => !r.breakStartTime === !r.breakEndTime), {
          message: "Give both a break start and a break end, or neither",
        })
        .refine(
          (rows) =>
            rows.every(
              (r) => !r.isWorkingDay || !r.breakStartTime || (r.startTime < r.breakStartTime && r.breakStartTime < r.breakEndTime! && r.breakEndTime! < r.endTime),
            ),
          { message: "A break must fall inside the working day" },
        ),
    }),
});

export const createBusinessCalendarHolidaySchema = z.object({
  body: z
    .object({
      date: z.string().regex(YYYYMMDD, "Expected YYYY-MM-DD"),
      name: z.string().min(1, "Name is required").max(150),
      startTime: z.string().regex(HHMM, "Expected HH:mm").nullable().optional(),
      endTime: z.string().regex(HHMM, "Expected HH:mm").nullable().optional(),
    })
    .refine((h) => !h.startTime === !h.endTime, { message: "Give both a start and an end time, or neither" })
    .refine((h) => !h.startTime || h.startTime < h.endTime!, { message: "The holiday's start time must be before its end time" }),
});
