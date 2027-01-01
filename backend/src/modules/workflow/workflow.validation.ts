import { z } from "zod";
import { STATE_TYPES } from "../../entities/master/WorkflowState";
import { OPERATORS, Condition } from "./conditions";

const id = z.string().uuid();
const optionalId = id.nullable().optional();

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.object({ all: z.array(conditionSchema).min(1) }).strict(),
    z.object({ any: z.array(conditionSchema).min(1) }).strict(),
    z.object({ field: z.string().min(1), operator: z.enum(OPERATORS), value: z.unknown().optional() }).strict(),
  ]),
) as z.ZodType<Condition>;

const selectors = {
  customerId: optionalId,
  applicationId: optionalId,
  applicationModuleId: optionalId,
  ticketTypeId: optionalId,
  categoryId: optionalId,
  priorityId: optionalId,
  severityId: optionalId,
};

export const createWorkflowSchema = z.object({
  body: z.object({
    workflowName: z.string().min(1).max(200),
    workflowCode: z.string().min(1).max(50).regex(/^[A-Za-z0-9_-]+$/, "Use letters, numbers, - and _ only"),
    description: z.string().max(500).nullable().optional(),
    /** Start from this workflow's latest definition (a template or a clone). */
    copyFromWorkflowId: id.optional(),
    ...selectors,
  }),
});

export const updateWorkflowSchema = z.object({
  body: z.object({ workflowName: z.string().min(1).max(200).optional(), description: z.string().max(500).nullable().optional(), ...selectors }),
});

export const definitionSchema = z.object({
  body: z.object({
    allowOverride: z.boolean().default(true),
    states: z
      .array(
        z.object({
          statusId: id,
          description: z.string().max(500).nullable().optional(),
          stateType: z.enum(STATE_TYPES).default("STANDARD"),
          isInitial: z.boolean().default(false),
          isTerminal: z.boolean().default(false),
          isCustomerVisible: z.boolean().default(true),
          responseSlaPauseOverride: z.boolean().nullable().optional(),
          resolutionSlaPauseOverride: z.boolean().nullable().optional(),
        }),
      )
      .max(100),
    transitions: z
      .array(
        z.object({
          fromStatusId: id,
          toStatusId: id,
          name: z.string().min(1).max(200),
          isAutomatic: z.boolean().default(false),
          customerAvailable: z.boolean().default(false),
          commentRequired: z.boolean().default(false),
          requiredRoleIds: z.array(id).default([]),
          requiredGroupIds: z.array(id).default([]),
          requiredFields: z.array(z.string().min(1)).default([]),
          guard: conditionSchema.nullable().optional(),
          approvalDefinitionId: optionalId,
          isActive: z.boolean().default(true),
        }),
      )
      .max(1000),
  }),
});

export type DefinitionInput = z.infer<typeof definitionSchema>["body"];

export const autoCloseSchema = z.object({
  body: z.object({ customerId: id.nullable().default(null), enabled: z.boolean(), days: z.number().int().min(1).max(365) }),
});

export const transitionSchema = z.object({
  body: z.object({
    statusId: id,
    version: z.number().int().positive(),
    comment: z.string().max(500).optional(),
    resolutionSummary: z.string().optional(),
    rootCause: z.string().optional(),
    correctiveAction: z.string().optional(),
    workaround: z.string().optional(),
    resolutionVersion: z.string().optional(),
    closureReason: z.string().max(255).optional(),
    reopenReason: z.string().max(255).optional(),
  }),
});

export const overrideSchema = z.object({
  body: transitionSchema.shape.body.extend({ reason: z.string().min(3).max(500) }),
});
