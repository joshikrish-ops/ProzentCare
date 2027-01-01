import { Request, Response } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { sendSuccess } from "../../utils/apiResponse";
import { paginationQuerySchema } from "../../utils/pagination";
import { AppError } from "../../utils/AppError";
import { businessCalendarsService } from "./business-calendars.service";
import { auditLogService, auditActorFrom, auditContextFrom } from "../audit/auditLog.service";
import { AUDIT_ACTIONS } from "../audit/auditLog.types";

export const businessCalendarsController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = paginationQuerySchema.parse(req.query);
    sendSuccess(res, await businessCalendarsService.list(query));
  }),

  getById: asyncHandler(async (req: Request, res: Response) => {
    sendSuccess(res, await businessCalendarsService.getById(req.params.id));
  }),

  create: asyncHandler(async (req: Request, res: Response) => {
    const dto = await businessCalendarsService.create(req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.BUSINESS_CALENDAR_CREATED,
      entityType: "BusinessCalendar",
      entityId: dto.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto, 201);
  }),

  update: asyncHandler(async (req: Request, res: Response) => {
    const dto = await businessCalendarsService.update(req.params.id, req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.BUSINESS_CALENDAR_UPDATED,
      entityType: "BusinessCalendar",
      entityId: dto.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  remove: asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) throw AppError.unauthorized();
    await businessCalendarsService.remove(req.params.id, req.user.id);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.BUSINESS_CALENDAR_DELETED,
      entityType: "BusinessCalendar",
      entityId: req.params.id,
      context: auditContextFrom(req),
    });
    sendSuccess(res, { message: "Business calendar deleted" });
  }),

  replaceHours: asyncHandler(async (req: Request, res: Response) => {
    const dto = await businessCalendarsService.replaceHours(req.params.id, req.body.hours);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.BUSINESS_CALENDAR_HOURS_UPDATED,
      entityType: "BusinessCalendar",
      entityId: req.params.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto);
  }),

  addHoliday: asyncHandler(async (req: Request, res: Response) => {
    const dto = await businessCalendarsService.addHoliday(req.params.id, req.body);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.BUSINESS_CALENDAR_HOLIDAY_ADDED,
      entityType: "BusinessCalendar",
      entityId: req.params.id,
      newValue: dto,
      context: auditContextFrom(req),
    });
    sendSuccess(res, dto, 201);
  }),

  removeHoliday: asyncHandler(async (req: Request, res: Response) => {
    await businessCalendarsService.removeHoliday(req.params.id, req.params.holidayId);
    await auditLogService.record({
      actor: auditActorFrom(req),
      action: AUDIT_ACTIONS.BUSINESS_CALENDAR_HOLIDAY_REMOVED,
      entityType: "BusinessCalendar",
      entityId: req.params.id,
      oldValue: { holidayId: req.params.holidayId },
      context: auditContextFrom(req),
    });
    sendSuccess(res, { message: "Holiday removed" });
  }),
};
