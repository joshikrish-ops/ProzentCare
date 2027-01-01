import { AppDataSource } from "../../database/data-source";
import { AppError } from "../../utils/AppError";
import { PaginatedResult, PaginationQuery, buildPaginatedResult } from "../../utils/pagination";
import { SeedTombstone } from "../../entities/master/SeedTombstone";
import { tombstoneSeed } from "../../utils/seed";
import { BusinessCalendar } from "../../entities/master/BusinessCalendar";
import { BusinessCalendarHours } from "../../entities/master/BusinessCalendarHours";
import { BusinessCalendarHoliday } from "../../entities/master/BusinessCalendarHoliday";
import { businessCalendarsRepository } from "./business-calendars.repository";
import {
  BusinessCalendarDetailDto,
  BusinessCalendarDto,
  BusinessCalendarHolidayDto,
  BusinessCalendarHoursDto,
  BusinessCalendarHoursInput,
  CreateBusinessCalendarHolidayInput,
  CreateBusinessCalendarInput,
  UpdateBusinessCalendarInput,
} from "./business-calendars.types";

/** Every new calendar starts with this week (Mon-Fri 09:00-17:00 working, weekends off) — the same defaults `seeds/seedSlaDefaults.ts` gives the one seeded "Default Business Hours" calendar — so a calendar is immediately usable by an SLA Policy Version the moment it's created, rather than needing a second call before it has any hours at all. `PUT /business-calendars/:id/hours` is how an admin then customizes it. */
const DEFAULT_WEEK: BusinessCalendarHoursInput[] = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
  dayOfWeek,
  isWorkingDay: dayOfWeek >= 1 && dayOfWeek <= 5,
  startTime: "09:00",
  endTime: "17:00",
}));

function toDto(calendar: BusinessCalendar): BusinessCalendarDto {
  return {
    id: calendar.id,
    name: calendar.name,
    description: calendar.description ?? null,
    timezone: calendar.timezone,
    isDefault: calendar.isDefault,
    status: calendar.status,
    createdAt: calendar.createdAt,
    updatedAt: calendar.updatedAt,
  };
}

function toHoursDto(row: BusinessCalendarHours): BusinessCalendarHoursDto {
  return { id: row.id, dayOfWeek: row.dayOfWeek, isWorkingDay: row.isWorkingDay, startTime: row.startTime, endTime: row.endTime, breakStartTime: row.breakStartTime ?? null, breakEndTime: row.breakEndTime ?? null };
}

function toHolidayDto(row: BusinessCalendarHoliday): BusinessCalendarHolidayDto {
  return { id: row.id, date: row.date, name: row.name, startTime: row.startTime ?? null, endTime: row.endTime ?? null };
}

/**
 * Phase 2 PRD — Business Calendar CRUD, development plan §2 Sprint 20.
 * Only CRUD + the standalone `businessHoursCalculator.ts` live here; no
 * calendar read by this module is wired into ticket/SLA creation yet —
 * that's Sprint 21's `SlaPolicyResolver`.
 */
export const businessCalendarsService = {
  async list(query: PaginationQuery): Promise<PaginatedResult<BusinessCalendarDto>> {
    const { items, total } = await businessCalendarsRepository.list(query);
    return buildPaginatedResult(items.map(toDto), total, query.page, query.pageSize);
  },

  async getById(id: string): Promise<BusinessCalendarDetailDto> {
    const calendar = await businessCalendarsRepository.findById(id);
    if (!calendar) throw AppError.notFound("BUSINESS_CALENDAR_NOT_FOUND", "Business calendar not found");
    const [hours, holidays] = await Promise.all([
      businessCalendarsRepository.hoursForCalendar(id),
      businessCalendarsRepository.holidaysForCalendar(id),
    ]);
    return { ...toDto(calendar), hours: hours.map(toHoursDto), holidays: holidays.map(toHolidayDto) };
  },

  async create(input: CreateBusinessCalendarInput): Promise<BusinessCalendarDetailDto> {
    const existing = await businessCalendarsRepository.findByName(input.name);
    if (existing) throw AppError.conflict("BUSINESS_CALENDAR_NAME_EXISTS", "A business calendar with this name already exists");

    const calendar = businessCalendarsRepository.repo().create({
      name: input.name,
      description: input.description ?? null,
      timezone: input.timezone,
      isDefault: false,
      status: input.status ?? "active",
    });
    const saved = await businessCalendarsRepository.save(calendar);
    await businessCalendarsRepository.replaceHours(saved.id, DEFAULT_WEEK);

    // The very first calendar in the system is always the default — there's
    // never a moment with zero default calendars — and an explicit
    // `isDefault: true` on any later create promotes it the same way.
    const currentDefault = await businessCalendarsRepository.findDefault();
    if (input.isDefault || !currentDefault) {
      await businessCalendarsRepository.setAsDefault(saved.id);
    }

    return businessCalendarsService.getById(saved.id);
  },

  async update(id: string, input: UpdateBusinessCalendarInput): Promise<BusinessCalendarDetailDto> {
    const calendar = await businessCalendarsRepository.findById(id);
    if (!calendar) throw AppError.notFound("BUSINESS_CALENDAR_NOT_FOUND", "Business calendar not found");

    if (input.name !== undefined && input.name !== calendar.name) {
      const existing = await businessCalendarsRepository.findByName(input.name);
      if (existing) throw AppError.conflict("BUSINESS_CALENDAR_NAME_EXISTS", "A business calendar with this name already exists");
      calendar.name = input.name;
    }
    if (input.description !== undefined) calendar.description = input.description;
    if (input.timezone !== undefined) calendar.timezone = input.timezone;
    if (input.status !== undefined) calendar.status = input.status;

    if (input.isDefault === false && calendar.isDefault) {
      throw AppError.badRequest(
        "BUSINESS_CALENDAR_MUST_HAVE_DEFAULT",
        "Set a different calendar as default before removing this one's default status",
      );
    }

    await businessCalendarsRepository.save(calendar);
    if (input.isDefault === true && !calendar.isDefault) {
      await businessCalendarsRepository.setAsDefault(id);
    }

    return businessCalendarsService.getById(id);
  },

  async remove(id: string, actorId: string): Promise<void> {
    const calendar = await businessCalendarsRepository.findById(id);
    if (!calendar) throw AppError.notFound("BUSINESS_CALENDAR_NOT_FOUND", "Business calendar not found");

    if (calendar.isDefault) {
      throw AppError.badRequest("BUSINESS_CALENDAR_IS_DEFAULT", "Set a different calendar as default before deleting this one");
    }
    const inUseCount = await businessCalendarsRepository.countPolicyVersionsUsing(id);
    if (inUseCount > 0) {
      throw AppError.conflict(
        "BUSINESS_CALENDAR_IN_USE",
        `This calendar is referenced by ${inUseCount} SLA policy version(s) and can't be deleted`,
      );
    }

    const key = calendar.name;
    await businessCalendarsRepository.remove(calendar);

    const tombstoneRepo = AppDataSource.getRepository(SeedTombstone);
    await tombstoneSeed(tombstoneRepo, "business_calendar", key, actorId);
  },

  async replaceHours(calendarId: string, rows: BusinessCalendarHoursInput[]): Promise<BusinessCalendarHoursDto[]> {
    const calendar = await businessCalendarsRepository.findById(calendarId);
    if (!calendar) throw AppError.notFound("BUSINESS_CALENDAR_NOT_FOUND", "Business calendar not found");
    const saved = await businessCalendarsRepository.replaceHours(calendarId, rows);
    return saved.sort((a, b) => a.dayOfWeek - b.dayOfWeek).map(toHoursDto);
  },

  async addHoliday(calendarId: string, input: CreateBusinessCalendarHolidayInput): Promise<BusinessCalendarHolidayDto> {
    const calendar = await businessCalendarsRepository.findById(calendarId);
    if (!calendar) throw AppError.notFound("BUSINESS_CALENDAR_NOT_FOUND", "Business calendar not found");

    const existing = await businessCalendarsRepository.findHolidayByDate(calendarId, input.date);
    if (existing) throw AppError.conflict("HOLIDAY_DATE_EXISTS", "This calendar already has a holiday on this date");

    const holiday = businessCalendarsRepository.holidayRepo().create({ ...input, businessCalendar: calendar });
    const saved = await businessCalendarsRepository.saveHoliday(holiday);
    return toHolidayDto(saved);
  },

  async removeHoliday(calendarId: string, holidayId: string): Promise<void> {
    const holiday = await businessCalendarsRepository.findHoliday(calendarId, holidayId);
    if (!holiday) throw AppError.notFound("HOLIDAY_NOT_FOUND", "Holiday not found");
    await businessCalendarsRepository.removeHoliday(holiday);
  },
};
