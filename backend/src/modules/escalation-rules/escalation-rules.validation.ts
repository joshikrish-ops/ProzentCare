import { z } from "zod";

const TRIGGER_TYPES = ["SLA_WARNING", "SLA_BREACH", "BREACH_DURATION", "MANUAL"] as const;

export const createEscalationRuleSchema = z.object({
  body: z
    .object({
      name: z.string().min(1, "Name is required").max(150),
      description: z.string().max(500).optional(),
      slaPolicyId: z.string().uuid().optional(),
      triggerType: z.enum(TRIGGER_TYPES),
      breachDurationMinutes: z.coerce.number().int().positive().optional(),
      fromSupportLevelId: z.string().uuid().optional(),
      targetSupportGroupId: z.string().uuid(),
      notifyEmails: z.string().max(1000).optional(),
      customerId: z.string().uuid().optional(),
      applicationId: z.string().uuid().optional(),
      priorityId: z.string().uuid().optional(),
      severityId: z.string().uuid().optional(),
    })
    // Same "cross-field validation belongs alongside the schema, not scattered in the service" reasoning as tickets.validation.ts's dateRangeGuard.
    .refine((v) => v.triggerType !== "BREACH_DURATION" || v.breachDurationMinutes !== undefined, {
      message: "breachDurationMinutes is required when triggerType is BREACH_DURATION",
      path: ["breachDurationMinutes"],
    }),
});

export const updateEscalationRuleSchema = z.object({
  body: z.object({
    name: z.string().min(1, "Name is required").max(150).optional(),
    description: z.string().max(500).optional(),
    slaPolicyId: z.string().uuid().nullable().optional(),
    triggerType: z.enum(TRIGGER_TYPES).optional(),
    breachDurationMinutes: z.coerce.number().int().positive().nullable().optional(),
    fromSupportLevelId: z.string().uuid().nullable().optional(),
    targetSupportGroupId: z.string().uuid().optional(),
    notifyEmails: z.string().max(1000).nullable().optional(),
    customerId: z.string().uuid().nullable().optional(),
    applicationId: z.string().uuid().nullable().optional(),
    priorityId: z.string().uuid().nullable().optional(),
    severityId: z.string().uuid().nullable().optional(),
    isActive: z.boolean().optional(),
  }),
});
