import { z } from "zod";
import { FIELD_TYPES } from "../../entities/master/CustomField";
import { conditionSchema } from "../workflow/workflow.validation";

const id = z.string().uuid();
const optionalId = id.nullable().optional();

export const fieldSchema = z.object({
  body: z.object({
    code: z.string().regex(/^[a-z][a-z0-9_]{1,59}$/, "Use lower-case letters, digits and underscores"),
    label: z.string().min(1).max(200),
    fieldType: z.enum(FIELD_TYPES),
    options: z.array(z.string().min(1).max(200)).max(200).default([]),
    helpText: z.string().max(500).nullable().optional(),
    customerVisible: z.boolean().default(true),
    customerEditable: z.boolean().default(true),
    isActive: z.boolean().default(true),
    maxLength: z.number().int().min(1).max(10_000).nullable().optional(),
  }),
});
export type FieldInput = z.infer<typeof fieldSchema>["body"];

const formField = z.object({
  fieldCode: z.string(),
  required: z.boolean().default(false),
  visibleWhen: conditionSchema.nullable().optional(),
  enabledWhen: conditionSchema.nullable().optional(),
  requiredWhen: conditionSchema.nullable().optional(),
  defaultValue: z.unknown().optional(),
  allowedValues: z.array(z.string()).nullable().optional(),
});
export const formDefinitionSchema = z.object({ sections: z.array(z.object({ title: z.string().max(200), fields: z.array(formField).max(100) })).max(20) });
export type FormDefinition = z.infer<typeof formDefinitionSchema>;

export const formSchema = z.object({
  body: z.object({
    name: z.string().min(1).max(200),
    code: z.string().min(1).max(60),
    description: z.string().max(500).nullable().optional(),
    context: z.enum(["CREATE", "UPDATE", "TRANSITION", "CLOSURE"]),
    customerId: optionalId,
    applicationId: optionalId,
    ticketTypeId: optionalId,
    categoryId: optionalId,
    status: z.enum(["draft", "active", "inactive"]).optional(),
    definition: formDefinitionSchema.optional(),
  }),
});
export type FormInput = z.infer<typeof formSchema>["body"];
