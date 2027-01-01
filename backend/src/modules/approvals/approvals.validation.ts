import { z } from "zod";

const id = z.string().uuid();
const optionalId = id.nullable().optional();
const minutes = z.number().int().min(1).max(525_600).nullable().optional();

export const definitionSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    description: z.string().max(500).nullable().optional(),
    calendarBasis: z.enum(["24x7", "business"]).default("24x7"),
    businessCalendarId: optionalId,
    dueMinutes: minutes,
    reminderMinutes: minutes,
    expiryAction: z.enum(["NOTIFY", "ESCALATE", "REJECT"]).default("NOTIFY"),
    escalationUserId: optionalId,
    commentRequired: z.boolean().default(false),
    allowSelfApproval: z.boolean().default(false),
    allowDelegation: z.boolean().default(true),
    rejectionStatusId: optionalId,
    changesStatusId: optionalId,
    isActive: z.boolean().default(true),
    effectiveFrom: z.coerce.date().nullable().optional(),
    effectiveTo: z.coerce.date().nullable().optional(),
    steps: z
      .array(
        z.object({
          stepOrder: z.number().int().min(1).max(20),
          name: z.string().min(1).max(200),
          approverType: z.enum(["user", "role", "group", "customer"]),
          approverId: optionalId,
          minApprovals: z.number().int().min(1).max(50).default(1),
        }),
      )
      .min(1)
      .max(40),
  }),
});
export type DefinitionInput = z.infer<typeof definitionSchema>["body"];

export const requestSchema = z.object({ body: z.object({ transitionId: id }) });
export const decisionSchema = z.object({ body: z.object({ comment: z.string().max(1000).optional() }) });
export const delegationSchema = z.object({
  body: z.object({ fromUserId: id.optional(), toUserId: id, startsAt: z.coerce.date(), endsAt: z.coerce.date(), reason: z.string().min(1).max(500) }),
});
