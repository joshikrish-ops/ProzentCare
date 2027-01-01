import { z } from "zod";
import { paginationQuerySchema } from "../../utils/pagination";

export const listUsersSchema = z.object({
  query: paginationQuerySchema,
  body: z.object({}).optional(),
});

export const createUserSchema = z.object({
  body: z.object({
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    email: z.string().email(),
    phone: z.string().optional(),
    roleId: z.string().uuid().or(z.string().min(1)),
    // PRD gap-fix (§9 "Pending" status): omitting `password` entirely
    // creates the user in "pending" status with an emailed account-setup
    // link instead — see users.service.ts's `create`.
    password: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/).optional(),
  }),
});

export const updateUserSchema = z.object({
  body: z.object({
    firstName: z.string().min(1).optional(),
    lastName: z.string().min(1).optional(),
    phone: z.string().optional(),
    roleId: z.string().min(1).optional(),
  }),
});

export const updateUserStatusSchema = z.object({
  body: z.object({
    status: z.enum(["active", "inactive", "locked"]),
  }),
});
