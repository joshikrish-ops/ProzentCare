import { z } from "zod";
import { dateRangeGuard } from "../../utils/dateRangeValidation";

/**
 * Round-3 gap-fix (finding #2, Sprint 17) — parsed straight from `req.query`,
 * same pattern as `dashboards.validation.ts`'s `customerDashboardFilterSchema`
 * (see that file's doc comment for why this isn't routed through the
 * `validate()` body middleware). One extra field beyond the customer
 * dashboard's filter set: `ticketTypeId`, since these reports break out by
 * more than the dashboard's KPI cards do.
 */
export const portalReportFilterSchema = z
  .object({
    applicationId: z.string().uuid().optional(),
    statusId: z.string().uuid().optional(),
    priorityId: z.string().uuid().optional(),
    severityId: z.string().uuid().optional(),
    ticketTypeId: z.string().uuid().optional(),
    createdFrom: z.coerce.date().optional(),
    createdTo: z.coerce.date().optional(),
  })
  .superRefine(dateRangeGuard("createdFrom", "createdTo"));
