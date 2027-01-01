import { businessCalendarsRepository } from "./business-calendars.repository";
import { BusinessCalendarConfig } from "./businessHoursCalculator";

/** A stored calendar in the shape the business-hours calculator reads. */
export async function loadCalendarConfig(calendarId: string): Promise<BusinessCalendarConfig | null> {
  const calendar = await businessCalendarsRepository.findById(calendarId);
  if (!calendar) return null;
  const [hours, holidays] = await Promise.all([
    businessCalendarsRepository.hoursForCalendar(calendarId),
    businessCalendarsRepository.holidaysForCalendar(calendarId),
  ]);
  return {
    timezone: calendar.timezone,
    hours: hours.map((h) => ({
      dayOfWeek: h.dayOfWeek,
      isWorkingDay: h.isWorkingDay,
      startTime: h.startTime,
      endTime: h.endTime,
      breakStartTime: h.breakStartTime,
      breakEndTime: h.breakEndTime,
    })),
    holidays: holidays.filter((h) => !h.startTime || !h.endTime).map((h) => h.date),
    partialHolidays: holidays.filter((h) => h.startTime && h.endTime).map((h) => ({ date: h.date, startTime: h.startTime!, endTime: h.endTime! })),
  };
}
