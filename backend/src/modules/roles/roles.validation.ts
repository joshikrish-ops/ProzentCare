import { z } from "zod";

const permissionIdsSchema = z.array(z.string().uuid()).default([]);

export const createRoleSchema = z.object({
  body: z.object({
    name: z.string().min(1, "Name is required").max(100),
    description: z.string().max(500).optional(),
    permissionIds: permissionIdsSchema.optional(),
  }),
});

/** Deliberately excludes `permissionIds` — see `roles.types.ts`'s `UpdateRoleInput` doc comment for why that's its own endpoint/schema below. */
export const updateRoleSchema = z.object({
  body: z.object({
    name: z.string().min(1, "Name is required").max(100).optional(),
    description: z.string().max(500).optional(),
  }),
});

export const updateRolePermissionsSchema = z.object({
  body: z.object({
    permissionIds: permissionIdsSchema,
  }),
});
