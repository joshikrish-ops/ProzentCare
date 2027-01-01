import { z } from "zod";
import { dateRangeGuard } from "../../utils/dateRangeValidation";

/**
 * PRD §29's Customer Dashboard filters, parsed straight from `req.query`
 * (same pattern as support-tickets.validation.ts's `supportQueueFilterSchema`
 * — see that file's doc comment for why this isn't routed through the
 * `validate()` body middleware).
 */
export const customerDashboardFilterSchema = z
  .object({
    applicationId: z.string().uuid().optional(),
    statusId: z.string().uuid().optional(),
    priorityId: z.string().uuid().optional(),
    severityId: z.string().uuid().optional(),
    createdFrom: z.coerce.date().optional(),
    createdTo: z.coerce.date().optional(),
  })
  .superRefine(dateRangeGuard("createdFrom", "createdTo"));

/**
 * The Support Dashboard's filters — a small subset of the Ticket Queue's
 * own `supportQueueFilterSchema` (Customer/Application/Date range only).
 * Deliberately not the full nine-field filter set: a dashboard is a
 * snapshot view, and the KPI cards (Unassigned/Critical/etc.) are meant to
 * read as "right now, across whatever's in scope" rather than a narrowly
 * pre-filtered slice — Customer/Application/date-range covers the real
 * "whose numbers am I looking at" question without over-fitting a filter
 * UI to a screen the PRD itself doesn't specify filters for at all.
 */
export const supportDashboardFilterSchema = z
  .object({
    customerId: z.string().uuid().optional(),
    applicationId: z.string().uuid().optional(),
    createdFrom: z.coerce.date().optional(),
    createdTo: z.coerce.date().optional(),
  })
  .superRefine(dateRangeGuard("createdFrom", "createdTo"));
