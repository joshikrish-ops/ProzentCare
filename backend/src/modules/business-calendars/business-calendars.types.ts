import { BusinessCalendarStatus } from "../../entities/master/BusinessCalendar";

export interface BusinessCalendarHoursDto {
  id: string;
  dayOfWeek: number;
  isWorkingDay: boolean;
  startTime: string;
  endTime: string;
  breakStartTime?: string | null;
  breakEndTime?: string | null;
}

export interface BusinessCalendarHolidayDto {
  id: string;
  date: string;
  name: string;
  startTime?: string | null;
  endTime?: string | null;
}

export interface BusinessCalendarDto {
  id: string;
  name: string;
  description: string | null;
  timezone: string;
  isDefault: boolean;
  status: BusinessCalendarStatus;
  createdAt: Date;
  updatedAt: Date;
}

/** `GET /business-calendars/:id` — the row plus its full week and holiday list, for the calendar detail/edit screen. */
export interface BusinessCalendarDetailDto extends BusinessCalendarDto {
  hours: BusinessCalendarHoursDto[];
  holidays: BusinessCalendarHolidayDto[];
}

export interface CreateBusinessCalendarInput {
  name: string;
  description?: string;
  timezone: string;
  isDefault?: boolean;
  status?: BusinessCalendarStatus;
}

export interface UpdateBusinessCalendarInput {
  name?: string;
  description?: string;
  timezone?: string;
  isDefault?: boolean;
  status?: BusinessCalendarStatus;
}

export interface BusinessCalendarHoursInput {
  dayOfWeek: number;
  isWorkingDay: boolean;
  startTime: string;
  endTime: string;
  breakStartTime?: string | null;
  breakEndTime?: string | null;
}

export interface CreateBusinessCalendarHolidayInput {
  date: string;
  name: string;
  startTime?: string | null;
  endTime?: string | null;
}
