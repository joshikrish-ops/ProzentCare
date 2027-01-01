import { z } from "zod";
import { dateRangeGuard } from "../../utils/dateRangeValidation";

/**
 * PRD §25.2's Ticket Queue filters, parsed straight from the query string
 * (`GET /support/tickets?...`) by the controller itself — the same
 * "parse `req.query` directly, don't go through the `validate()` body
 * middleware" pattern `utils/pagination.ts`'s `paginationQuerySchema` uses
 * (see tickets.controller.ts's `list`), since `validate()` only ever
 * writes its parsed result back onto `req.body`, never `req.query`.
 */
export const supportQueueFilterSchema = z.object({
  customerId: z.string().uuid().optional(),
  applicationId: z.string().uuid().optional(),
  /** Round-2 gap-fix (Tier 1 #4) — PRD §32 Advanced Search's Module filter; the data was already denormalized here, just never exposed. */
  moduleId: z.string().uuid().optional(),
  statusId: z.string().uuid().optional(),
  priorityId: z.string().uuid().optional(),
  severityId: z.string().uuid().optional(),
  ticketTypeId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  assigneeId: z.string().uuid().optional(),
  createdFrom: z.coerce.date().optional(),
  createdTo: z.coerce.date().optional(),
  /** Round-2 gap-fix (Tier 1 #4) — PRD §32's Updated-Date range, distinct from Created-Date above. */
  updatedFrom: z.coerce.date().optional(),
  updatedTo: z.coerce.date().optional(),
  /** Sprint 23 (SLA UI) — the At-Risk queue view; see `SLA_AT_RISK_LEAD_MINUTES` in support-tickets.repository.ts for what "AT_RISK" means. */
  slaStatus: z.enum(["AT_RISK", "BREACHED", "NOT_ASSIGNED"]).optional(),
  supportLevelId: z.string().uuid().optional(),
  slaPolicyId: z.string().uuid().optional(),
  escalated: z.enum(["true", "false"]).optional(),
  dueBefore: z.coerce.date().optional(),
})
  .superRefine(dateRangeGuard("createdFrom", "createdTo"))
  .superRefine(dateRangeGuard("updatedFrom", "updatedTo"));
