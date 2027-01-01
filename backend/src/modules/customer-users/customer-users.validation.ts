import { z } from "zod";

export const createTenantUserSchema = z.object({
  body: z.object({
    firstName: z.string().min(1),
    lastName: z.string().min(1),
    email: z.string().email(),
    phone: z.string().optional(),
    role: z.enum(["customer_admin", "customer_user"]),
    // Round-3 gap-fix — optional, mirroring backend/src/modules/users/users.validation.ts's
    // createUserSchema: omitting this sends an account-setup invite instead.
    password: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/).optional(),
  }),
});

export const updateTenantUserSchema = z.object({
  body: z.object({
    firstName: z.string().min(1).optional(),
    lastName: z.string().min(1).optional(),
    phone: z.string().optional(),
    role: z.enum(["customer_admin", "customer_user"]).optional(),
  }),
});

export const updateTenantUserStatusSchema = z.object({
  body: z.object({
    status: z.enum(["active", "inactive", "locked"]),
  }),
});
