import { z } from "zod";

export const customerLoginSchema = z.object({
  body: z.object({
    customerCode: z.string().min(1, "Customer code is required"),
    email: z.string().email(),
    password: z.string().min(1, "Password is required"),
  }),
});

/** Round-2 gap-fix (New Gap 12) — the tenant-side counterpart to auth.validation.ts's `forgotPasswordSchema`. */
export const customerForgotPasswordSchema = z.object({
  body: z.object({
    customerCode: z.string().min(1, "Company code is required"),
    email: z.string().email(),
  }),
});

/** Round-2 gap-fix (New Gap 12) — the tenant-side counterpart to auth.validation.ts's `resetPasswordSchema`. */
export const customerResetPasswordSchema = z.object({
  body: z.object({
    customerCode: z.string().min(1, "Company code is required"),
    token: z.string().min(1, "Reset token is required"),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[A-Z]/, "Password must contain an uppercase letter")
      .regex(/[0-9]/, "Password must contain a number"),
  }),
});

export const customerRefreshSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1),
  }),
});

/** PRD gap-fix (§25/§26 "Profile" screen) — the tenant-side counterpart to auth.validation.ts's `updateProfileSchema`. */
export const updateTenantProfileSchema = z.object({
  body: z.object({
    firstName: z.string().min(1).optional(),
    lastName: z.string().min(1).optional(),
    phone: z.string().optional(),
  }),
});

export const changeTenantPasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/[A-Z]/, "Password must contain an uppercase letter")
      .regex(/[0-9]/, "Password must contain a number"),
  }),
});
