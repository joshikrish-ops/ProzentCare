export type BusinessCalendarStatus = "active" | "inactive";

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
  /** Set for a part-day holiday. */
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
  createdAt: string;
  updatedAt: string;
}

export interface BusinessCalendarDetailDto extends BusinessCalendarDto {
  hours: BusinessCalendarHoursDto[];
  holidays: BusinessCalendarHolidayDto[];
}
