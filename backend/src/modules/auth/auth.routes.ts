import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authController } from "./auth.controller";
import { customerAuthController } from "./customerAuth.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { authenticateTenant } from "../../middleware/tenantAuth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { loginSchema, refreshSchema, forgotPasswordSchema, resetPasswordSchema, updateProfileSchema, changePasswordSchema } from "./auth.validation";
import {
  customerLoginSchema,
  customerRefreshSchema,
  updateTenantProfileSchema,
  changeTenantPasswordSchema,
  customerForgotPasswordSchema,
  customerResetPasswordSchema,
} from "./customerAuth.validation";
import { env } from "../../config/env";

const router = Router();

// PRD §50 "rate limiting" — brute-force protection specifically on the
// credential-checking endpoints, tighter than the general API limiter
// mounted in app.ts.
const authLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.LOGIN_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: "TOO_MANY_ATTEMPTS", message: "Too many attempts, please try again later" } },
});

/**
 * @openapi
 * /auth/login:
 *   post:
 *     summary: Log in with email and password
 *     tags: [Auth]
 */
router.post("/login", authLimiter, validate(loginSchema), authController.login);

/**
 * @openapi
 * /auth/refresh:
 *   post:
 *     summary: Exchange a refresh token for a new access/refresh token pair
 *     tags: [Auth]
 */
router.post("/refresh", validate(refreshSchema), authController.refresh);

/**
 * @openapi
 * /auth/forgot-password:
 *   post:
 *     summary: Request a password reset link
 *     tags: [Auth]
 */
router.post("/forgot-password", authLimiter, validate(forgotPasswordSchema), authController.forgotPassword);

/**
 * @openapi
 * /auth/reset-password:
 *   post:
 *     summary: Reset password using a reset token
 *     tags: [Auth]
 */
router.post("/reset-password", authLimiter, validate(resetPasswordSchema), authController.resetPassword);

/**
 * @openapi
 * /auth/logout:
 *   post:
 *     summary: Revoke all outstanding sessions for the current user
 *     tags: [Auth]
 *     security: [{ bearerAuth: [] }]
 */
router.post("/logout", authenticate, authController.logout);

/**
 * @openapi
 * /auth/me:
 *   get:
 *     summary: Get the current user's profile and permissions
 *     tags: [Auth]
 *     security: [{ bearerAuth: [] }]
 */
router.get("/me", authenticate, authController.me);

/**
 * PRD gap-fix (§25/§26 "Profile" screen) — self-service profile edit and
 * password change, distinct from an admin editing another user's record
 * via `PATCH /users/:id`.
 */
router.put("/profile", authenticate, validate(updateProfileSchema), authController.updateProfile);
router.post("/change-password", authenticate, validate(changePasswordSchema), authController.changePassword);

/**
 * Sprint 5: the customer-portal counterpart to the four routes above — see
 * customerAuth.service.ts's doc comment for why a tenant user logs in with
 * `customerCode` + `email` + `password` instead of just `email` +
 * `password`, and middleware/tenantAuth.middleware.ts for the parallel
 * `req.tenantUser` this populates instead of `req.user`.
 */
router.post("/customer-login", authLimiter, validate(customerLoginSchema), customerAuthController.login);
router.post("/customer-refresh", validate(customerRefreshSchema), customerAuthController.refresh);

/** Round-2 gap-fix (New Gap 12) — the tenant-side counterpart to `/auth/forgot-password` and `/auth/reset-password`. */
router.post(
  "/customer-forgot-password",
  authLimiter,
  validate(customerForgotPasswordSchema),
  customerAuthController.forgotPassword,
);
router.post(
  "/customer-reset-password",
  authLimiter,
  validate(customerResetPasswordSchema),
  customerAuthController.resetPassword,
);
router.post("/customer-logout", authenticateTenant, customerAuthController.logout);
router.get("/customer-me", authenticateTenant, customerAuthController.me);

/** PRD gap-fix (§25/§26 "Profile" screen) — the tenant-side counterpart to `/auth/profile` and `/auth/change-password`. */
router.put("/customer-profile", authenticateTenant, validate(updateTenantProfileSchema), customerAuthController.updateProfile);
router.post(
  "/customer-change-password",
  authenticateTenant,
  validate(changeTenantPasswordSchema),
  customerAuthController.changePassword,
);

export default router;
