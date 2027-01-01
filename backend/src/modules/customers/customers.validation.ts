import { z } from "zod";

// Uppercase-friendly but stored as-typed; TenantConnectionManager lowercases
// and sanitizes it further when deriving a schema/database identifier, so
// this only needs to rule out characters that would make a confusing code,
// not ones that would break the tenant key (that sanitization step handles
// any input safely regardless).
const codeSchema = z
  .string()
  .min(2)
  .max(20)
  .regex(/^[A-Za-z0-9_-]+$/, "Code may only contain letters, numbers, underscores, and hyphens");

export const createCustomerSchema = z.object({
  body: z.object({
    name: z.string().min(1),
    code: codeSchema,
    address: z.string().optional(),
    country: z.string().optional(),
    timezone: z.string().optional(),
    email: z.string().email(),
    phone: z.string().optional(),
  }),
});

export const updateCustomerSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    address: z.string().optional(),
    country: z.string().optional(),
    timezone: z.string().optional(),
    email: z.string().email().optional(),
    phone: z.string().optional(),
  }),
});

export const updateCustomerStatusSchema = z.object({
  body: z.object({
    status: z.enum(["active", "inactive"]),
  }),
});
