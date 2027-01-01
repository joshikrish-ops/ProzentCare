import { z } from "zod";

export const createSlaPolicySchema = z.object({
  body: z.object({
    name: z.string().min(1, "Name is required").max(150),
    description: z.string().max(500).optional(),
    customerId: z.string().uuid().optional(),
    applicationId: z.string().uuid().optional(),
    ticketTypeId: z.string().uuid().optional(),
    severityId: z.string().uuid().optional(),
    effectiveFrom: z.coerce.date().optional(),
    effectiveTo: z.coerce.date().optional(),
  }),
});

export const updateSlaPolicySchema = z.object({
  body: z.object({
    name: z.string().min(1, "Name is required").max(150).optional(),
    description: z.string().max(500).optional(),
    customerId: z.string().uuid().nullable().optional(),
    applicationId: z.string().uuid().nullable().optional(),
    ticketTypeId: z.string().uuid().nullable().optional(),
    severityId: z.string().uuid().nullable().optional(),
    effectiveFrom: z.coerce.date().nullable().optional(),
    effectiveTo: z.coerce.date().nullable().optional(),
  }),
});

const createSlaPolicyRuleSchema = z.object({
  priorityId: z.string().uuid(),
  responseTimeMinutes: z.coerce.number().int().positive(),
  resolutionTimeMinutes: z.coerce.number().int().positive(),
  warningThresholdPercent: z.coerce.number().int().min(1).max(100).optional(),
  criticalThresholdPercent: z.coerce.number().int().min(1).max(100).optional(),
  warningRemainingMinutes: z.coerce.number().int().positive().optional(),
});

export const createSlaPolicyVersionSchema = z.object({
  body: z.object({
    businessCalendarId: z.string().uuid().optional(),
    calculationMode: z.enum(["business_hours", "24x7"]),
    effectiveFrom: z.string().datetime().optional(),
    rules: z
      .array(createSlaPolicyRuleSchema)
      .min(1, "At least one priority rule is required")
      .refine(
        (rules) =>
          rules.every((r) => r.warningThresholdPercent == null || r.criticalThresholdPercent == null || r.criticalThresholdPercent > r.warningThresholdPercent),
        { message: "The critical threshold must be higher than the warning threshold" },
      ),
  }),
});
