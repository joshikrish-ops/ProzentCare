import { businessHoursCalculator, BusinessCalendarConfig } from "../../src/modules/business-calendars/businessHoursCalculator";
import { createBusinessCalendarHolidaySchema } from "../../src/modules/business-calendars/business-calendars.validation";
import { toCustomerTicket } from "../../src/modules/tickets/customerView";
import { escalateTicketSchema } from "../../src/modules/tickets/tickets.validation";
import { TicketDto } from "../../src/modules/tickets/tickets.types";

// 2026-06-01 is a Monday.
const calendar: BusinessCalendarConfig = {
  timezone: "UTC",
  hours: [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    isWorkingDay: dayOfWeek >= 1 && dayOfWeek <= 5,
    startTime: "09:00",
    endTime: "17:00",
    breakStartTime: "12:00",
    breakEndTime: "13:00",
  })),
  holidays: ["2026-06-03"],
  partialHolidays: [{ date: "2026-06-02", startTime: "13:00", endTime: "17:00" }],
};
const at = (iso: string) => new Date(`2026-06-${iso}:00.000Z`);

describe("business hours with breaks and partial holidays", () => {
  it("does not count the break", () => {
    expect(businessHoursCalculator.addBusinessMinutes(at("01T11:00"), 120, calendar)).toEqual(at("01T14:00"));
    expect(businessHoursCalculator.isWithinBusinessHours(at("01T12:30"), calendar)).toBe(false);
  });

  it("skips the closed part of a partial holiday and all of a full one", () => {
    // Tuesday is open 09:00-12:00 only; Wednesday is closed.
    expect(businessHoursCalculator.addBusinessMinutes(at("02T11:00"), 120, calendar)).toEqual(at("04T10:00"));
  });

  it("measures working minutes between two instants", () => {
    expect(businessHoursCalculator.businessMinutesBetween(at("01T11:00"), at("01T14:00"), calendar)).toBe(120);
    expect(businessHoursCalculator.businessMinutesBetween(at("02T11:00"), at("04T10:00"), calendar)).toBe(120);
    expect(businessHoursCalculator.businessMinutesBetween(at("01T14:00"), at("01T11:00"), calendar)).toBe(0);
  });

  it("rejects a holiday with only one time", () => {
    expect(createBusinessCalendarHolidaySchema.safeParse({ body: { date: "2026-06-02", name: "Half", startTime: "13:00" } }).success).toBe(false);
  });
});

describe("customer view of a ticket", () => {
  const ticket = {
    rootCause: "x",
    correctiveAction: "y",
    allowedStatusIds: ["s"],
    history: [{ eventType: "created" }, { eventType: "escalated" }, { eventType: "escalation_acknowledged" }, { eventType: "internal_note_added" }],
    comments: [{ isInternal: false }, { isInternal: true }],
    sla: { events: [{}], pauses: [{ reason: "internal" }], response: { state: "RUNNING" } },
    supportLevelId: "l",
    supportLevelName: "L3",
    supportGroupId: "g",
    supportGroupName: "Dev",
    escalationLevel: 2,
    escalations: [{ notes: "secret" }],
  } as unknown as TicketDto;

  it("removes internal routing, escalation, notes and SLA internals", () => {
    const view = toCustomerTicket(ticket);
    expect(view.history.map((h) => h.eventType)).toEqual(["created"]);
    expect(view.comments).toHaveLength(1);
    expect(view.sla).toMatchObject({ events: [], pauses: [], response: { state: "RUNNING" } });
    expect(view).toMatchObject({
      rootCause: null,
      correctiveAction: null,
      allowedStatusIds: [],
      supportLevelName: null,
      supportGroupName: null,
      escalationLevel: 0,
      escalations: [],
    });
  });
});

describe("manual escalation", () => {
  const targetSupportGroupId = "11111111-1111-4111-8111-111111111111";

  it("requires a reason", () => {
    expect(escalateTicketSchema.safeParse({ body: { targetSupportGroupId } }).success).toBe(false);
    expect(escalateTicketSchema.safeParse({ body: { targetSupportGroupId, notes: "   " } }).success).toBe(false);
    expect(escalateTicketSchema.safeParse({ body: { targetSupportGroupId, notes: "Needs a developer" } }).success).toBe(true);
  });
});
