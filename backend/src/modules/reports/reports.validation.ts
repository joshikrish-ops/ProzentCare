import { z } from "zod";
import { dateRangeGuard } from "../../utils/dateRangeValidation";

/** Same field set as `support-tickets.validation.ts`'s `supportQueueFilterSchema` (PRD §32's Advanced Search fields) — every report filters the same way the Ticket Queue does. Parsed straight from `req.query`, same pattern as every other filter schema in this codebase. */
export const reportFilterSchema = z
  .object({
    customerId: z.string().uuid().optional(),
    applicationId: z.string().uuid().optional(),
    statusId: z.string().uuid().optional(),
    priorityId: z.string().uuid().optional(),
    severityId: z.string().uuid().optional(),
    ticketTypeId: z.string().uuid().optional(),
    assigneeId: z.string().uuid().optional(),
    createdFrom: z.coerce.date().optional(),
    createdTo: z.coerce.date().optional(),
  })
  .superRefine(dateRangeGuard("createdFrom", "createdTo"));
