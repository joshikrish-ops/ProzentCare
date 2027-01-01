import { z } from "zod";
import { conditionSchema } from "../workflow/workflow.validation";

const id = z.string().uuid();
const optionalId = id.nullable().optional();

export const TRIGGERS = [
  "TICKET_CREATED", "TICKET_UPDATED", "STATUS_TRANSITION_REQUESTED", "STATUS_CHANGED", "ASSIGNMENT_CHANGED", "PRIORITY_CHANGED", "SEVERITY_CHANGED",
  "COMMENT_ADDED", "CUSTOMER_RESPONDED", "APPROVAL_REQUESTED", "APPROVAL_COMPLETED", "APPROVAL_REJECTED", "SLA_WARNING", "SLA_BREACHED", "SLA_COMPLETED",
  "TICKET_ESCALATED", "TICKET_RESOLVED", "TICKET_REOPENED", "TICKET_CLOSED",
] as const;

/** Only these exist: rules are data and can never carry code, SQL or commands (§12.4). */
export const actionSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("set_field"), field: z.enum(["tags", "businessImpact", "usersAffected", "environment", "customerReference"]), value: z.string().max(1000) }),
  z.object({ type: z.literal("set_priority"), priorityId: id }),
  z.object({ type: z.literal("set_severity"), severityId: id }),
  z.object({ type: z.literal("set_category"), categoryId: id }),
  z.object({ type: z.literal("set_ticket_type"), ticketTypeId: id }),
  z.object({ type: z.literal("assign"), supportGroupId: optionalId, assigneeId: optionalId }),
  z.object({ type: z.literal("transition"), statusId: id }),
  z.object({ type: z.literal("request_approval"), statusId: id }),
  z.object({ type: z.literal("notify"), recipient: z.enum(["assignee", "group", "user"]), userId: optionalId, title: z.string().min(1).max(200), message: z.string().min(1).max(1000) }),
  z.object({ type: z.literal("internal_note"), text: z.string().min(1).max(5000) }),
  z.object({ type: z.literal("set_custom_field"), fieldCode: z.string(), value: z.unknown() }),
  z.object({ type: z.literal("sla"), operation: z.enum(["pause", "resume"]) }),
  z.object({ type: z.literal("escalate"), supportGroupId: id }),
  z.object({ type: z.literal("audit"), message: z.string().min(1).max(200) }),
]);
export type RuleAction = z.infer<typeof actionSchema>;

export const businessRuleSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    description: z.string().max(500).nullable().optional(),
    triggerEvent: z.enum(TRIGGERS),
    customerId: optionalId,
    applicationId: optionalId,
    conditions: conditionSchema.nullable().optional(),
    actions: z.array(actionSchema).min(1).max(20),
    priorityOrder: z.number().int().min(1).max(10_000).default(100),
    stopProcessing: z.boolean().default(false),
    effectiveFrom: z.coerce.date().nullable().optional(),
    effectiveTo: z.coerce.date().nullable().optional(),
  }),
});
export type BusinessRuleInput = z.infer<typeof businessRuleSchema>["body"];
