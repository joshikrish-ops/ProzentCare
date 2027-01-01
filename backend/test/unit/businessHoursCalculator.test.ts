import {
  BusinessCalendarConfig,
  NoWorkingTimeError,
  businessHoursCalculator,
} from "../../src/modules/business-calendars/businessHoursCalculator";

/**
 * Sprint 20 — the `BusinessHoursCalculator` development plan §1.5
 * schedules. Reference dates below are real 2026 weekdays (Jan 5, 2026 is
 * a Monday; Jan 9 is the following Friday; Jan 12 is the Monday after
 * that) rather than relative "today" math, so a failure is easy to reason
 * about independently of when the suite runs.
 */

const UTC_MON_FRI: BusinessCalendarConfig = {
  timezone: "UTC",
  hours: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    isWorkingDay: dayOfWeek >= 1 && dayOfWeek <= 5,
    startTime: "09:00",
    endTime: "17:00",
  })),
  holidays: [],
};

describe("businessHoursCalculator.addBusinessMinutes", () => {
  it("adds minutes within the same working window", () => {
    const start = new Date("2026-01-05T10:00:00Z"); // Monday 10:00 UTC
    const result = businessHoursCalculator.addBusinessMinutes(start, 60, UTC_MON_FRI);
    expect(result.toISOString()).toBe("2026-01-05T11:00:00.000Z");
  });

  it("rolls the remainder into the next working day, skipping the weekend", () => {
    const start = new Date("2026-01-09T16:30:00Z"); // Friday 16:30 UTC, 30 min left before 17:00 close
    const result = businessHoursCalculator.addBusinessMinutes(start, 90, UTC_MON_FRI);
    // 30 min used Friday (16:30 -> 17:00), 60 min remaining -> Monday 09:00 -> 10:00
    expect(result.toISOString()).toBe("2026-01-12T10:00:00.000Z");
  });

  it("skips a holiday that falls within the window", () => {
    const calendar: BusinessCalendarConfig = { ...UTC_MON_FRI, holidays: ["2026-01-06"] }; // Tuesday
    const start = new Date("2026-01-05T16:00:00Z"); // Monday 16:00 UTC, 60 min left before close
    const result = businessHoursCalculator.addBusinessMinutes(start, 120, calendar);
    // 60 min used Monday, 60 min remaining; Tuesday is a holiday, so it lands Wednesday 09:00 -> 10:00
    expect(result.toISOString()).toBe("2026-01-07T10:00:00.000Z");
  });

  it("clamps a start before the working window to the window's start", () => {
    const start = new Date("2026-01-05T03:00:00Z"); // Monday 03:00 UTC, before 09:00 open
    const result = businessHoursCalculator.addBusinessMinutes(start, 30, UTC_MON_FRI);
    expect(result.toISOString()).toBe("2026-01-05T09:30:00.000Z");
  });

  it("rolls to the next working day when the start is already after hours", () => {
    const start = new Date("2026-01-05T20:00:00Z"); // Monday 20:00 UTC, after 17:00 close
    const result = businessHoursCalculator.addBusinessMinutes(start, 30, UTC_MON_FRI);
    expect(result.toISOString()).toBe("2026-01-06T09:30:00.000Z");
  });

  it("rolls a start that falls on a non-working day to the next working day", () => {
    const start = new Date("2026-01-10T12:00:00Z"); // Saturday
    const result = businessHoursCalculator.addBusinessMinutes(start, 15, UTC_MON_FRI);
    expect(result.toISOString()).toBe("2026-01-12T09:15:00.000Z"); // Monday
  });

  it("adds zero minutes without moving past the working-hours clamp", () => {
    const start = new Date("2026-01-05T03:00:00Z"); // before open
    const result = businessHoursCalculator.addBusinessMinutes(start, 0, UTC_MON_FRI);
    expect(result.toISOString()).toBe("2026-01-05T09:00:00.000Z");
  });

  it("rejects a negative minute count", () => {
    expect(() => businessHoursCalculator.addBusinessMinutes(new Date(), -1, UTC_MON_FRI)).toThrow(RangeError);
  });

  it("throws NoWorkingTimeError for a calendar with no working days at all", () => {
    const calendar: BusinessCalendarConfig = {
      ...UTC_MON_FRI,
      hours: UTC_MON_FRI.hours.map((h) => ({ ...h, isWorkingDay: false })),
    };
    expect(() => businessHoursCalculator.addBusinessMinutes(new Date("2026-01-05T10:00:00Z"), 60, calendar)).toThrow(
      NoWorkingTimeError,
    );
  });

  it("correctly converts a non-UTC IANA timezone's local working hours", () => {
    // America/New_York is UTC-5 in January (standard time, no DST).
    const calendar: BusinessCalendarConfig = { ...UTC_MON_FRI, timezone: "America/New_York" };
    const start = new Date("2026-01-05T13:00:00Z"); // 08:00 local — before the 09:00 local open
    const result = businessHoursCalculator.addBusinessMinutes(start, 30, calendar);
    // Clamp to 09:00 local (14:00Z), then +30 min -> 09:30 local -> 14:30Z
    expect(result.toISOString()).toBe("2026-01-05T14:30:00.000Z");
  });
});

describe("businessHoursCalculator.isWithinBusinessHours", () => {
  it("is true inside a working window", () => {
    expect(businessHoursCalculator.isWithinBusinessHours(new Date("2026-01-05T12:00:00Z"), UTC_MON_FRI)).toBe(true);
  });

  it("is false outside a working window on a working day", () => {
    expect(businessHoursCalculator.isWithinBusinessHours(new Date("2026-01-05T20:00:00Z"), UTC_MON_FRI)).toBe(false);
  });

  it("is false on a non-working day even during the same clock hours", () => {
    expect(businessHoursCalculator.isWithinBusinessHours(new Date("2026-01-10T12:00:00Z"), UTC_MON_FRI)).toBe(false); // Saturday
  });

  it("is false on a holiday even during working hours", () => {
    const calendar: BusinessCalendarConfig = { ...UTC_MON_FRI, holidays: ["2026-01-05"] };
    expect(businessHoursCalculator.isWithinBusinessHours(new Date("2026-01-05T12:00:00Z"), calendar)).toBe(false);
  });
});
