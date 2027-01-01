import { z } from "zod";
import { paginationQuerySchema } from "../../utils/pagination";

export const listApplicationsSchema = z.object({
  query: paginationQuerySchema,
  body: z.object({}).optional(),
});

export const createApplicationSchema = z.object({
  body: z.object({
    name: z.string().min(1),
    code: z.string().min(1),
    description: z.string().optional(),
    version: z.string().optional(),
    logo: z.string().optional(),
    owner: z.string().optional(),
  }),
});

export const updateApplicationSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    code: z.string().min(1).optional(),
    description: z.string().optional(),
    version: z.string().optional(),
    logo: z.string().optional(),
    owner: z.string().optional(),
  }),
});

export const updateApplicationStatusSchema = z.object({
  body: z.object({
    status: z.enum(["active", "inactive"]),
  }),
});
