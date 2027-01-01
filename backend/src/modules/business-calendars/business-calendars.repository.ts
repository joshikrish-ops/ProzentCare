import { AppDataSource } from "../../database/data-source";
import { BusinessCalendar } from "../../entities/master/BusinessCalendar";
import { BusinessCalendarHours } from "../../entities/master/BusinessCalendarHours";
import { BusinessCalendarHoliday } from "../../entities/master/BusinessCalendarHoliday";
import { SlaPolicyVersion } from "../../entities/master/SlaPolicyVersion";
import { PaginationQuery } from "../../utils/pagination";
import { BusinessCalendarHoursInput } from "./business-calendars.types";

const ALLOWED_SORT_COLUMNS = new Set(["name", "timezone", "isDefault", "status", "createdAt", "updatedAt"]);

export const businessCalendarsRepository = {
  repo: () => AppDataSource.getRepository(BusinessCalendar),
  hoursRepo: () => AppDataSource.getRepository(BusinessCalendarHours),
  holidayRepo: () => AppDataSource.getRepository(BusinessCalendarHoliday),

  async list(query: PaginationQuery) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "name";
    const qb = businessCalendarsRepository.repo().createQueryBuilder("cal");

    if (query.search) {
      qb.andWhere("LOWER(cal.name) LIKE LOWER(:search)", { search: `%${query.search}%` });
    }

    qb.orderBy(`cal.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  findById(id: string) {
    return businessCalendarsRepository.repo().findOne({ where: { id } });
  },

  findByName(name: string) {
    return businessCalendarsRepository.repo().findOne({ where: { name } });
  },

  findDefault() {
    return businessCalendarsRepository.repo().findOne({ where: { isDefault: true } });
  },

  hoursForCalendar(calendarId: string) {
    return businessCalendarsRepository
      .hoursRepo()
      .find({ where: { businessCalendar: { id: calendarId } }, order: { dayOfWeek: "ASC" } });
  },

  holidaysForCalendar(calendarId: string) {
    return businessCalendarsRepository
      .holidayRepo()
      .find({ where: { businessCalendar: { id: calendarId } }, order: { date: "ASC" } });
  },

  findHoliday(calendarId: string, holidayId: string) {
    return businessCalendarsRepository.holidayRepo().findOne({ where: { id: holidayId, businessCalendar: { id: calendarId } } });
  },

  findHolidayByDate(calendarId: string, date: string) {
    return businessCalendarsRepository.holidayRepo().findOne({ where: { date, businessCalendar: { id: calendarId } } });
  },

  /** Referenced-by check for delete — a calendar in use by any SLA policy version (current or historical) can't be removed out from under it. Queries `SlaPolicyVersion` directly rather than importing the `sla` module's own repository, the same "read-only cross-module reference validation" shape `escalation-rules.service.ts` already uses for `slaPoliciesRepository`. */
  countPolicyVersionsUsing(calendarId: string): Promise<number> {
    return AppDataSource.getRepository(SlaPolicyVersion).count({ where: { businessCalendar: { id: calendarId } } });
  },

  save(calendar: BusinessCalendar) {
    return businessCalendarsRepository.repo().save(calendar);
  },

  async remove(calendar: BusinessCalendar) {
    await businessCalendarsRepository.repo().remove(calendar);
  },

  /** Unsets `isDefault` on every other calendar and sets it on `calendarId`, atomically — so there's never a moment with zero or two default calendars. Mirrors `sla-policies.repository.ts`'s `createVersionWithRules` "flip the old one off inside the same transaction" shape. */
  async setAsDefault(calendarId: string): Promise<void> {
    await AppDataSource.transaction(async (manager) => {
      await manager.update(BusinessCalendar, { isDefault: true }, { isDefault: false });
      await manager.update(BusinessCalendar, { id: calendarId }, { isDefault: true });
    });
  },

  /** Replaces a calendar's full week atomically (delete-then-recreate inside one transaction) — simpler and just as safe as a per-row upsert given there are always exactly 7 rows, and avoids leaving a stale 8th row behind if `dayOfWeek` values were ever adjusted by a caller bypassing validation. */
  async replaceHours(calendarId: string, rows: BusinessCalendarHoursInput[]): Promise<BusinessCalendarHours[]> {
    return AppDataSource.transaction(async (manager) => {
      const hoursRepo = manager.getRepository(BusinessCalendarHours);
      await hoursRepo.delete({ businessCalendar: { id: calendarId } });
      const created = rows.map((r) => hoursRepo.create({ ...r, businessCalendar: { id: calendarId } as BusinessCalendar }));
      return hoursRepo.save(created);
    });
  },

  saveHoliday(holiday: BusinessCalendarHoliday) {
    return businessCalendarsRepository.holidayRepo().save(holiday);
  },

  async removeHoliday(holiday: BusinessCalendarHoliday) {
    await businessCalendarsRepository.holidayRepo().remove(holiday);
  },
};
