import { createHash, randomBytes } from "node:crypto";
import { AppError } from "../../utils/AppError";
import { comparePassword, hashPassword } from "../../utils/password";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../../utils/jwt";
import { resolvePermissionsForRole } from "../../utils/permissionResolver";
import { authRepository } from "./auth.repository";
import { AuthenticatedUserDto, AuthTokens, LoginInput, UpdateProfileInput } from "./auth.types";
import { logger } from "../../config/logger";
import { env } from "../../config/env";
import { emailDeliveryService } from "../notifications/emailDelivery.service";
import { renderNotificationEmail } from "../notifications/notifications.templates";
import { NOTIFICATION_EVENTS } from "../notifications/notifications.types";
import { User } from "../../entities/master/User";

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

async function issueTokens(userId: string, roleId: string, tokenVersion: number): Promise<AuthTokens> {
  return {
    accessToken: signAccessToken({ sub: userId, roleId, tokenVersion }),
    refreshToken: signRefreshToken({ sub: userId, tokenVersion }),
  };
}

export const authService = {
  async login(input: LoginInput): Promise<AuthTokens & { user: AuthenticatedUserDto }> {
    const user = await authRepository.findByEmail(input.email);
    // Same error for "no such user" and "wrong password" — PRD §50 wants no
    // account enumeration via the login endpoint.
    if (!user) throw AppError.unauthorized("INVALID_CREDENTIALS", "Invalid email or password");

    // PRD gap-fix (§9): "pending"/"locked" get their own message (an admin
    // support call needs to know which one it is) — a small, deliberate
    // trade against pure no-enumeration purism, same call this project
    // already made for the plain "not active" case below.
    if (user.status === "pending") {
      throw AppError.forbidden("USER_PENDING", "This account hasn't been activated yet. Check your email for the setup link, or ask an administrator to resend it.");
    }
    if (user.status === "locked") {
      throw AppError.forbidden("USER_LOCKED", "This account has been locked after repeated failed sign-in attempts. Contact your administrator to unlock it.");
    }
    if (user.status !== "active") {
      throw AppError.forbidden("USER_INACTIVE", "This account is not active. Contact your administrator.");
    }

    const valid = await comparePassword(input.password, user.passwordHash);
    if (!valid) {
      // PRD gap-fix (§7): count this account's own consecutive failures —
      // distinct from middleware/rateLimit.middleware.ts's per-IP login
      // rate limiter, which slows a brute-force script but never locks the
      // account it's targeting.
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= env.FAILED_LOGIN_LOCK_THRESHOLD) {
        user.status = "locked";
        user.lockedAt = new Date();
        await authRepository.save(user);
        logger.info("User account locked after repeated failed logins", { userId: user.id, attempts: user.failedLoginAttempts });
        throw AppError.forbidden("USER_LOCKED", "This account has been locked after repeated failed sign-in attempts. Contact your administrator to unlock it.");
      }
      await authRepository.save(user);
      throw AppError.unauthorized("INVALID_CREDENTIALS", "Invalid email or password");
    }

    user.failedLoginAttempts = 0;
    user.lastLogin = new Date();
    await authRepository.save(user);

    const tokens = await issueTokens(user.id, user.role.id, user.tokenVersion);
    const permissions = await resolvePermissionsForRole(user.role.id);

    logger.info("User logged in", { userId: user.id });

    return {
      ...tokens,
      user: {
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        email: user.email,
        phone: user.phone ?? null,
        role: { id: user.role.id, name: user.role.name },
        permissions: [...permissions].sort(),
      },
    };
  },

  async refresh(refreshToken: string): Promise<AuthTokens> {
    let payload;
    try {
      payload = verifyRefreshToken(refreshToken);
    } catch {
      throw AppError.unauthorized("INVALID_REFRESH_TOKEN", "Refresh token is invalid or expired");
    }

    const user = await authRepository.findById(payload.sub);
    if (!user || user.status !== "active") {
      throw AppError.unauthorized("INVALID_REFRESH_TOKEN", "Refresh token is invalid or expired");
    }
    if (user.tokenVersion !== payload.tokenVersion) {
      throw AppError.unauthorized("TOKEN_REVOKED", "This session has been revoked, please log in again");
    }

    return issueTokens(user.id, user.role.id, user.tokenVersion);
  },

  /** "Log out securely" (PRD §8): revokes every outstanding token for this user, not just the current one. */
  async logout(userId: string): Promise<void> {
    const user = await authRepository.findById(userId);
    if (!user) return;
    user.tokenVersion += 1;
    await authRepository.save(user);
  },

  async me(userId: string): Promise<AuthenticatedUserDto> {
    const user = await authRepository.findById(userId);
    if (!user) throw AppError.notFound("USER_NOT_FOUND", "User not found");
    const permissions = await resolvePermissionsForRole(user.role.id);
    return {
      id: user.id,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      phone: user.phone ?? null,
      role: { id: user.role.id, name: user.role.name },
      permissions: [...permissions].sort(),
    };
  },

  /** PRD gap-fix (§25/§26 "Profile" screen) — a user editing their own name/phone; see `UpdateProfileInput`'s doc comment for what this deliberately excludes. */
  async updateProfile(userId: string, input: UpdateProfileInput): Promise<AuthenticatedUserDto> {
    const user = await authRepository.findById(userId);
    if (!user) throw AppError.notFound("USER_NOT_FOUND", "User not found");
    if (input.firstName !== undefined) user.firstName = input.firstName;
    if (input.lastName !== undefined) user.lastName = input.lastName;
    if (input.phone !== undefined) user.phone = input.phone;
    await authRepository.save(user);
    logger.info("User updated their own profile", { userId });
    return authService.me(userId);
  },

  /**
   * PRD gap-fix (§25/§26 "Profile" screen) — self-service change, distinct
   * from an admin editing another user's record (which has no "change
   * password" capability at all, by design — see users.service.ts). Bumps
   * `tokenVersion` the same way `resetPassword` does (revokes every other
   * outstanding session), but — unlike `resetPassword`, which expects the
   * caller to log back in — immediately issues a fresh token pair for
   * *this* session so the person isn't logged out of the very form they
   * just used.
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<AuthTokens> {
    const user = await authRepository.findById(userId);
    if (!user) throw AppError.notFound("USER_NOT_FOUND", "User not found");
    const valid = await comparePassword(currentPassword, user.passwordHash);
    if (!valid) throw AppError.unauthorized("INVALID_CURRENT_PASSWORD", "Current password is incorrect");

    user.passwordHash = await hashPassword(newPassword);
    user.tokenVersion += 1;
    await authRepository.save(user);
    logger.info("User changed their own password", { userId });

    return issueTokens(user.id, user.role.id, user.tokenVersion);
  },

  /**
   * Always resolves successfully regardless of whether the email exists —
   * PRD §50 "secure password reset", no account enumeration. Sprint 8: the
   * token is now emailed via the "Password Reset" template
   * (notifications.templates.ts) over the vendor SMTP channel — best-effort,
   * same as every other notification (`emailService.send()` never throws,
   * so a bad SMTP config never turns this into a 500). Non-production
   * environments still return the token directly as well, so the flow
   * stays testable end-to-end without a real mailbox.
   */
  async forgotPassword(email: string): Promise<{ resetToken?: string }> {
    const user = await authRepository.findByEmail(email);
    if (!user) return {};

    const token = randomBytes(32).toString("hex");
    user.resetTokenHash = hashToken(token);
    user.resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await authRepository.save(user);

    logger.info("Password reset requested", { userId: user.id });

    const resetUrl = `${env.CORS_ORIGIN}/reset-password?token=${token}`;
    const rendered = await renderNotificationEmail(NOTIFICATION_EVENTS.PASSWORD_RESET, {
      recipientName: `${user.firstName} ${user.lastName}`,
      resetUrl,
      expiresInMinutes: String(Math.round(RESET_TOKEN_TTL_MS / 60000)),
    });
    await emailDeliveryService.enqueue({ sensitive: true, channel: "vendor", to: user.email, subject: rendered.subject, html: rendered.html, text: rendered.text });

    if (process.env.NODE_ENV !== "production") {
      return { resetToken: token };
    }
    return {};
  },

  /**
   * PRD gap-fix (§9): called by users.service.ts's `create` when an admin
   * creates a user with no password. Reuses exactly the reset-token
   * machinery `forgotPassword`/`resetPassword` already have (same hash,
   * same TTL, same table columns) — the only difference is which template
   * gets emailed and that the caller already has the `User` row in hand
   * (a brand-new user, mid-`create`, has no need to be re-looked-up by
   * email the way a real "forgot password" request does).
   */
  async issueAccountSetupInvite(user: User): Promise<void> {
    const token = randomBytes(32).toString("hex");
    user.resetTokenHash = hashToken(token);
    user.resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await authRepository.save(user);

    const setupUrl = `${env.CORS_ORIGIN}/reset-password?token=${token}`;
    const rendered = await renderNotificationEmail(NOTIFICATION_EVENTS.ACCOUNT_SETUP, {
      recipientName: `${user.firstName} ${user.lastName}`,
      resetUrl: setupUrl,
      expiresInMinutes: String(Math.round(RESET_TOKEN_TTL_MS / 60000)),
    });
    await emailDeliveryService.enqueue({ sensitive: true, channel: "vendor", to: user.email, subject: rendered.subject, html: rendered.html, text: rendered.text });

    logger.info("Account setup invite sent", { userId: user.id });
  },

  /**
   * Round-2 gap-fix (§26.3 "Reset Password" — a distinct User Management
   * function from Create/Edit/Activate/Deactivate, which nothing
   * implemented before this). Reuses the exact same reset-token machinery
   * as `forgotPassword`/`issueAccountSetupInvite` — the only difference is
   * this is admin-initiated (no email-lookup, the caller already has the
   * `User` row) and works for an already-**active** user, unlike
   * `issueAccountSetupInvite`, which is only ever called for a brand-new
   * "pending" account. Emails the same "Password Reset" template
   * `forgotPassword` uses, since from the recipient's point of view this
   * *is* a password reset — the fact that an admin triggered it rather
   * than the user themselves isn't a different email, just a different
   * caller.
   */
  async issueAdminPasswordReset(user: User): Promise<void> {
    const token = randomBytes(32).toString("hex");
    user.resetTokenHash = hashToken(token);
    user.resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await authRepository.save(user);

    const resetUrl = `${env.CORS_ORIGIN}/reset-password?token=${token}`;
    const rendered = await renderNotificationEmail(NOTIFICATION_EVENTS.PASSWORD_RESET, {
      recipientName: `${user.firstName} ${user.lastName}`,
      resetUrl,
      expiresInMinutes: String(Math.round(RESET_TOKEN_TTL_MS / 60000)),
    });
    await emailDeliveryService.enqueue({ sensitive: true, channel: "vendor", to: user.email, subject: rendered.subject, html: rendered.html, text: rendered.text });

    logger.info("Admin-initiated password reset issued", { userId: user.id });
  },

  async resetPassword(token: string, newPassword: string): Promise<void> {
    const tokenHash = hashToken(token);
    const user = await authRepository.findByResetTokenHash(tokenHash);

    if (!user || !user.resetTokenExpiresAt || user.resetTokenExpiresAt.getTime() < Date.now()) {
      throw AppError.badRequest("INVALID_RESET_TOKEN", "This reset link is invalid or has expired");
    }

    user.passwordHash = await hashPassword(newPassword);
    user.resetTokenHash = null;
    user.resetTokenExpiresAt = null;
    user.tokenVersion += 1; // invalidate every existing session

    // PRD gap-fix (§9): completing account setup is what moves a
    // freshly-invited user from "pending" to "active" — see users.service.ts's
    // `create` for how a passwordless invite gets into "pending" in the
    // first place. Successfully proving ownership of the mailbox via a
    // valid, unexpired reset token is also treated as a legitimate way to
    // clear a "locked" account (PRD §7) and its failed-attempt counter —
    // the same trust boundary the "pending" transition already relies on.
    if (user.status === "pending" || user.status === "locked") {
      user.status = "active";
    }
    user.failedLoginAttempts = 0;
    user.lockedAt = null;

    await authRepository.save(user);

    logger.info("Password reset completed", { userId: user.id });
  },
};
