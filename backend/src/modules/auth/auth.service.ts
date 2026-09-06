import { createHash, randomBytes } from "node:crypto";
import { AppError } from "../../utils/AppError";
import { comparePassword, hashPassword } from "../../utils/password";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../../utils/jwt";
import { resolvePermissionsForRole } from "../../utils/permissionResolver";
import { authRepository } from "./auth.repository";
import { AuthenticatedUserDto, AuthTokens, LoginInput } from "./auth.types";
import { logger } from "../../config/logger";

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

    if (user.status !== "active") {
      throw AppError.forbidden("USER_INACTIVE", "This account is not active. Contact your administrator.");
    }

    const valid = await comparePassword(input.password, user.passwordHash);
    if (!valid) throw AppError.unauthorized("INVALID_CREDENTIALS", "Invalid email or password");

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
      role: { id: user.role.id, name: user.role.name },
      permissions: [...permissions].sort(),
    };
  },

  /**
   * Always resolves successfully regardless of whether the email exists —
   * PRD §50 "secure password reset", no account enumeration. The token
   * itself would be emailed by the notification service in Sprint 8; until
   * that exists, non-production environments return it directly so the
   * flow is testable end-to-end.
   */
  async forgotPassword(email: string): Promise<{ resetToken?: string }> {
    const user = await authRepository.findByEmail(email);
    if (!user) return {};

    const token = randomBytes(32).toString("hex");
    user.resetTokenHash = hashToken(token);
    user.resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await authRepository.save(user);

    logger.info("Password reset requested", { userId: user.id });

    if (process.env.NODE_ENV !== "production") {
      return { resetToken: token };
    }
    // TODO(Sprint 8): send via the notification/email service instead.
    return {};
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
    await authRepository.save(user);

    logger.info("Password reset completed", { userId: user.id });
  },
};
