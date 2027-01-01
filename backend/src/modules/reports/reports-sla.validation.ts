import { z } from "zod";
import { dateRangeGuard } from "../../utils/dateRangeValidation";

/** Deliberately narrower than `reportFilterSchema` (Phase 1's Ticket reports) — see `reports-sla.types.ts`'s own doc comment for why: `SlaInstanceIndex` has no `applicationId`/`statusId`/`severityId`/`ticketTypeId`/`assigneeId` column to filter by. */
export const slaReportFilterSchema = z
  .object({
    customerId: z.string().uuid().optional(),
    priorityId: z.string().uuid().optional(),
    createdFrom: z.coerce.date().optional(),
    createdTo: z.coerce.date().optional(),
  })
  .superRefine(dateRangeGuard("createdFrom", "createdTo"));
