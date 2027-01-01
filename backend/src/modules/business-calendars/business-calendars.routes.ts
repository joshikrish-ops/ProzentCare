import { Router } from "express";
import { businessCalendarsController } from "./business-calendars.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/permission.middleware";
import { validate } from "../../middleware/validate.middleware";
import {
  createBusinessCalendarHolidaySchema,
  createBusinessCalendarSchema,
  replaceBusinessCalendarHoursSchema,
  updateBusinessCalendarSchema,
} from "./business-calendars.validation";
import { PERMISSIONS } from "../../constants/permissions";

/**
 * Phase 2 PRD — development plan §2 Sprint 20, mounted at
 * `/business-calendars` (routes/index.ts). Hours and holidays are nested
 * sub-resources of their calendar (`/business-calendars/:id/hours`,
 * `/business-calendars/:id/holidays`), same "sub-resource of its owner"
 * shape as Support Groups -> Members — both gated by `CALENDAR_UPDATE`
 * (editing a calendar's week or holiday list is an update to that
 * calendar), not a new permission set.
 */
const router = Router();
router.use(authenticate);

router.get("/", requirePermission(PERMISSIONS.CALENDAR_VIEW), businessCalendarsController.list);
router.get("/:id", requirePermission(PERMISSIONS.CALENDAR_VIEW), businessCalendarsController.getById);
router.post(
  "/",
  requirePermission(PERMISSIONS.CALENDAR_CREATE),
  validate(createBusinessCalendarSchema),
  businessCalendarsController.create,
);
router.put(
  "/:id",
  requirePermission(PERMISSIONS.CALENDAR_UPDATE),
  validate(updateBusinessCalendarSchema),
  businessCalendarsController.update,
);
router.delete("/:id", requirePermission(PERMISSIONS.CALENDAR_DELETE), businessCalendarsController.remove);

router.put(
  "/:id/hours",
  requirePermission(PERMISSIONS.CALENDAR_UPDATE),
  validate(replaceBusinessCalendarHoursSchema),
  businessCalendarsController.replaceHours,
);

router.post(
  "/:id/holidays",
  requirePermission(PERMISSIONS.CALENDAR_UPDATE),
  validate(createBusinessCalendarHolidaySchema),
  businessCalendarsController.addHoliday,
);
router.delete("/:id/holidays/:holidayId", requirePermission(PERMISSIONS.CALENDAR_UPDATE), businessCalendarsController.removeHoliday);

export default router;
