import { z } from "zod";

/** PRD §64.2/§64.3 fields shared by both create forms, the edit form and both detail screens. */
export const CONTEXT_FIELDS = [
  { key: "apiReference", label: "API / endpoint reference", type: "text" },
  { key: "databaseReference", label: "Database reference", type: "text" },
  { key: "errorMessage", label: "Error message", type: "textarea" },
  { key: "logReference", label: "Log / reference information", type: "textarea" },
  { key: "businessProcess", label: "Business process affected", type: "text" },
  { key: "desiredResolutionDate", label: "Desired resolution date", type: "date" },
] as const;

export type ContextFieldKey = (typeof CONTEXT_FIELDS)[number]["key"];

export const contextFieldsShape = {
  apiReference: z.string().max(255).optional(),
  databaseReference: z.string().max(255).optional(),
  errorMessage: z.string().optional(),
  logReference: z.string().optional(),
  businessProcess: z.string().max(255).optional(),
  desiredResolutionDate: z.string().optional(),
};
