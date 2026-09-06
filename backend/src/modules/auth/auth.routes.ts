import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authController } from "./auth.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { validate } from "../../middleware/validate.middleware";
import { loginSchema, refreshSchema, forgotPasswordSchema, resetPasswordSchema } from "./auth.validation";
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

export default router;
