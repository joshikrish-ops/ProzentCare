import { z } from "zod";
import { dateRangeGuard } from "../../utils/dateRangeValidation";

/** Parsed straight from `req.query`, same pattern as `dashboards.validation.ts`/`support-tickets.validation.ts`. */
export const auditLogFilterSchema = z
  .object({
    userId: z.string().uuid().optional(),
    action: z.string().optional(),
    entityType: z.string().optional(),
    createdFrom: z.coerce.date().optional(),
    createdTo: z.coerce.date().optional(),
  })
  .superRefine(dateRangeGuard("createdFrom", "createdTo"));
