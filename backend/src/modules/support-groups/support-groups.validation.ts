import { z } from "zod";

export const createSupportGroupSchema = z.object({
  body: z.object({
    name: z.string().min(1, "Name is required").max(150),
    description: z.string().max(500).optional(),
    supportLevelId: z.string().uuid(),
  }),
});

export const updateSupportGroupSchema = z.object({
  body: z.object({
    name: z.string().min(1, "Name is required").max(150).optional(),
    description: z.string().max(500).optional(),
    supportLevelId: z.string().uuid().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  }),
});

export const addSupportGroupMemberSchema = z.object({
  body: z.object({
    userId: z.string().uuid(),
    role: z.enum(["member", "lead"]).optional(),
  }),
});
