import { z } from "zod";
import { conditionSchema } from "../workflow/workflow.validation";

const id = z.string().uuid();

export const ruleSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    priorityOrder: z.number().int().min(1).max(10_000).default(100),
    isActive: z.boolean().default(true),
    effectiveFrom: z.coerce.date().nullable().optional(),
    effectiveTo: z.coerce.date().nullable().optional(),
    stopProcessing: z.boolean().default(true),
    triggerEvents: z.array(z.enum(["TICKET_CREATED", "TICKET_UPDATED", "STATUS_CHANGED"])).min(1).default(["TICKET_CREATED"]),
    conditions: conditionSchema.nullable().optional(),
    businessCalendarId: id.nullable().optional(),
    supportGroupId: id.nullable().optional(),
    assigneeId: id.nullable().optional(),
    strategy: z.enum(["group", "specific", "least_loaded"]),
    routingReason: z.string().max(255).nullable().optional(),
    notify: z.boolean().default(true),
  }),
});
export type RuleInput = z.infer<typeof ruleSchema>["body"];

export const routingSettingsSchema = z.object({ body: z.object({ fallbackGroupId: id.nullable(), managerUserId: id.nullable() }) });
