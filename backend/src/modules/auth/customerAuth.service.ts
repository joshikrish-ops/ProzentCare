import { createHash, randomBytes } from "node:crypto";
import { AppDataSource } from "../../database/data-source";
import { Customer } from "../../entities/master/Customer";
import { TenantUser } from "../../entities/tenant/TenantUser";
import { tenantConnectionManager } from "../../database/tenant-connection-manager";
import { AppError } from "../../utils/AppError";
import { comparePassword } from "../../utils/password";
import { signTenantAccessToken, signTenantRefreshToken, verifyTenantRefreshToken } from "../../utils/jwt";
import { CustomerLoginInput, TenantAuthTokens, AuthenticatedTenantUserDto, UpdateTenantProfileInput } from "./customerAuth.types";
import { hashPassword } from "../../utils/password";
import { logger } from "../../config/logger";
import { env } from "../../config/env";
import { emailDeliveryService } from "../notifications/emailDelivery.service";
import { renderNotificationEmail } from "../notifications/notifications.templates";
import { NOTIFICATION_EVENTS } from "../notifications/notifications.types";

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour — same TTL as auth.service.ts's vendor-side flow.

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * The customer-portal counterpart to auth.service.ts — see
 * TenantUser.ts's "Sprint 5 resolution" note for why this exists as a
 * parallel flow instead of teaching `/auth/login` to also check tenant
 * stores: a tenant user's email is only unique WITHIN one customer's
 * tenant store, not globally, so there is no way to find "which tenant
 * store has this email" without either a customer identifier up front or
 * a new master-store index to fan every login out against. `customerCode`
 * (Customer.code — already unique, already the identifier
 * TenantConnectionManager derives a tenant's schema/database name from) is
 * the simplest correct answer available without inventing new
 * synchronization machinery: the customer portal's login form asks for it
 * alongside email/password, the same way many multi-tenant products ask
 * for a company/workspace identifier before credentials. A friendlier UX
 * (a "forgot my company code" flow, or a global email index) is a
 * reasonable later improvement, not Sprint 5 scope.
 */
async function resolveCustomer(customerCode: string): Promise<Customer> {
  const customer = await AppDataSource.getRepository(Customer).findOneBy({ code: customerCode });
  // Same "invalid credentials" message whether the code, email, or
  // password was wrong — PRD §50 "no account enumeration," extended here
  // to cover the customer-code field the vendor login doesn't have.
  if (!customer || customer.status !== "active" || customer.provisioningStatus !== "provisioned") {
    throw AppError.unauthorized("INVALID_CREDENTIALS", "Invalid customer code, email, or password");
  }
  return customer;
}

function toDto(customer: Customer, user: TenantUser): AuthenticatedTenantUserDto {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone ?? null,
    role: user.role,
    customerId: customer.id,
    customerName: customer.name,
  };
}

function issueTokens(customer: Customer, user: TenantUser): TenantAuthTokens {
  return {
    accessToken: signTenantAccessToken({ sub: user.id, customerId: customer.id, role: user.role, tokenVersion: user.tokenVersion }),
    refreshToken: signTenantRefreshToken({ sub: user.id, customerId: customer.id, tokenVersion: user.tokenVersion }),
  };
}

export const customerAuthService = {
  async login(input: CustomerLoginInput): Promise<TenantAuthTokens & { user: AuthenticatedTenantUserDto }> {
    const customer = await resolveCustomer(input.customerCode);
    const ds = await tenantConnectionManager.getConnection(customer);

    const user = await ds.getRepository(TenantUser).findOne({ where: { email: input.email } });
    if (!user) throw AppError.unauthorized("INVALID_CREDENTIALS", "Invalid customer code, email, or password");
    // PRD gap-fix (§9): "locked" gets its own message — see auth.service.ts's identical vendor-side call.
    if (user.status === "locked") {
      throw AppError.forbidden("USER_LOCKED", "This account has been locked after repeated failed sign-in attempts. Contact your administrator to unlock it.");
    }
    if (user.status !== "active") {
      throw AppError.forbidden("USER_INACTIVE", "This account is not active. Contact your administrator.");
    }

    const valid = await comparePassword(input.password, user.passwordHash);
    if (!valid) {
      // PRD gap-fix (§7) — same per-account failed-attempt counter as the vendor side (auth.service.ts's `login`).
      user.failedLoginAttempts += 1;
      if (user.failedLoginAttempts >= env.FAILED_LOGIN_LOCK_THRESHOLD) {
        user.status = "locked";
        user.lockedAt = new Date();
        await ds.getRepository(TenantUser).save(user);
        logger.info("Customer user account locked after repeated failed logins", { tenantUserId: user.id, customerId: customer.id, attempts: user.failedLoginAttempts });
        throw AppError.forbidden("USER_LOCKED", "This account has been locked after repeated failed sign-in attempts. Contact your administrator to unlock it.");
      }
      await ds.getRepository(TenantUser).save(user);
      throw AppError.unauthorized("INVALID_CREDENTIALS", "Invalid customer code, email, or password");
    }

    user.failedLoginAttempts = 0;
    user.lastLogin = new Date();
    await ds.getRepository(TenantUser).save(user);

    logger.info("Customer user logged in", { tenantUserId: user.id, customerId: customer.id });

    return { ...issueTokens(customer, user), user: toDto(customer, user) };
  },

  async refresh(refreshToken: string): Promise<TenantAuthTokens> {
    let payload;
    try {
      payload = verifyTenantRefreshToken(refreshToken);
    } catch {
      throw AppError.unauthorized("INVALID_REFRESH_TOKEN", "Refresh token is invalid or expired");
    }

    const customer = await AppDataSource.getRepository(Customer).findOneBy({ id: payload.customerId });
    if (!customer || customer.provisioningStatus !== "provisioned") {
      throw AppError.unauthorized("INVALID_REFRESH_TOKEN", "Refresh token is invalid or expired");
    }

    const ds = await tenantConnectionManager.getConnection(customer);
    const user = await ds.getRepository(TenantUser).findOne({ where: { id: payload.sub } });
    if (!user || user.status !== "active") {
      throw AppError.unauthorized("INVALID_REFRESH_TOKEN", "Refresh token is invalid or expired");
    }
    if (user.tokenVersion !== payload.tokenVersion) {
      throw AppError.unauthorized("TOKEN_REVOKED", "This session has been revoked, please log in again");
    }

    return issueTokens(customer, user);
  },

  /** Same "revoke every outstanding session" semantics as auth.service.ts's vendor-side logout. */
  async logout(customerId: string, userId: string): Promise<void> {
    const customer = await AppDataSource.getRepository(Customer).findOneBy({ id: customerId });
    if (!customer) return;
    const ds = await tenantConnectionManager.getConnection(customer);
    const user = await ds.getRepository(TenantUser).findOne({ where: { id: userId } });
    if (!user) return;
    user.tokenVersion += 1;
    await ds.getRepository(TenantUser).save(user);
  },

  /** PRD gap-fix (§25/§26 "Profile" screen) — the tenant-side counterpart to auth.service.ts's `updateProfile`. */
  async updateProfile(customerId: string, userId: string, input: UpdateTenantProfileInput): Promise<AuthenticatedTenantUserDto> {
    const customer = await AppDataSource.getRepository(Customer).findOneBy({ id: customerId });
    if (!customer) throw AppError.notFound("CUSTOMER_NOT_FOUND", "Customer not found");
    const ds = await tenantConnectionManager.getConnection(customer);
    const user = await ds.getRepository(TenantUser).findOne({ where: { id: userId } });
    if (!user) throw AppError.notFound("USER_NOT_FOUND", "User not found");

    if (input.firstName !== undefined) user.firstName = input.firstName;
    if (input.lastName !== undefined) user.lastName = input.lastName;
    if (input.phone !== undefined) user.phone = input.phone;
    const saved = await ds.getRepository(TenantUser).save(user);
    logger.info("Customer user updated their own profile", { tenantUserId: userId, customerId });
    return toDto(customer, saved);
  },

  /** PRD gap-fix (§25/§26 "Profile" screen) — the tenant-side counterpart to auth.service.ts's `changePassword`; see that method's doc comment for why it reissues tokens for the current session instead of forcing an immediate re-login. */
  async changePassword(customerId: string, userId: string, currentPassword: string, newPassword: string): Promise<TenantAuthTokens> {
    const customer = await AppDataSource.getRepository(Customer).findOneBy({ id: customerId });
    if (!customer) throw AppError.notFound("CUSTOMER_NOT_FOUND", "Customer not found");
    const ds = await tenantConnectionManager.getConnection(customer);
    const user = await ds.getRepository(TenantUser).findOne({ where: { id: userId } });
    if (!user) throw AppError.notFound("USER_NOT_FOUND", "User not found");

    const valid = await comparePassword(currentPassword, user.passwordHash);
    if (!valid) throw AppError.unauthorized("INVALID_CURRENT_PASSWORD", "Current password is incorrect");

    user.passwordHash = await hashPassword(newPassword);
    user.tokenVersion += 1;
    const saved = await ds.getRepository(TenantUser).save(user);
    logger.info("Customer user changed their own password", { tenantUserId: userId, customerId });

    return issueTokens(customer, saved);
  },

  /**
   * Round-2 gap-fix (New Gap 12, §8 "Forgot/reset password") — the
   * tenant-side counterpart to auth.service.ts's `forgotPassword`. Needs
   * `customerCode` up front, same reasoning as `login`/`resolveCustomer`
   * above: a bare email can't be resolved to "which tenant store" without
   * it. Always resolves successfully regardless of whether the customer
   * code or email match anything real — PRD §50 "no account enumeration",
   * same trade `resolveCustomer` already makes for login.
   */
  async forgotPassword(customerCode: string, email: string): Promise<{ resetToken?: string }> {
    const customer = await AppDataSource.getRepository(Customer).findOneBy({ code: customerCode });
    if (!customer || customer.status !== "active" || customer.provisioningStatus !== "provisioned") {
      return {};
    }
    const ds = await tenantConnectionManager.getConnection(customer);
    const user = await ds.getRepository(TenantUser).findOne({ where: { email } });
    if (!user) return {};

    const token = randomBytes(32).toString("hex");
    user.resetTokenHash = hashToken(token);
    user.resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await ds.getRepository(TenantUser).save(user);

    logger.info("Customer password reset requested", { tenantUserId: user.id, customerId: customer.id });

    const resetUrl = `${env.CORS_ORIGIN}/portal/reset-password?token=${token}&customerCode=${encodeURIComponent(customer.code)}`;
    const rendered = await renderNotificationEmail(NOTIFICATION_EVENTS.PASSWORD_RESET, {
      recipientName: `${user.firstName} ${user.lastName}`,
      resetUrl,
      expiresInMinutes: String(Math.round(RESET_TOKEN_TTL_MS / 60000)),
    });
    await emailDeliveryService.enqueue({ sensitive: true, channel: "customer", to: user.email, subject: rendered.subject, html: rendered.html, text: rendered.text });

    if (process.env.NODE_ENV !== "production") {
      return { resetToken: token };
    }
    return {};
  },

  /**
   * Round-3 gap-fix (customer-portal self-service user management) — the
   * tenant-side counterpart to auth.service.ts's `issueAccountSetupInvite`.
   * Called by customer-users.service.ts's `create`/`resendInvite` when a
   * Customer Administrator creates a user with no password. Reuses the
   * exact same reset-token machinery as `issueAdminPasswordReset` below —
   * only the email template and log line differ.
   */
  async issueAccountSetupInvite(customer: Customer, user: TenantUser): Promise<void> {
    const ds = await tenantConnectionManager.getConnection(customer);
    const token = randomBytes(32).toString("hex");
    user.resetTokenHash = hashToken(token);
    user.resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await ds.getRepository(TenantUser).save(user);

    const setupUrl = `${env.CORS_ORIGIN}/portal/reset-password?token=${token}&customerCode=${encodeURIComponent(customer.code)}`;
    const rendered = await renderNotificationEmail(NOTIFICATION_EVENTS.ACCOUNT_SETUP, {
      recipientName: `${user.firstName} ${user.lastName}`,
      resetUrl: setupUrl,
      expiresInMinutes: String(Math.round(RESET_TOKEN_TTL_MS / 60000)),
    });
    await emailDeliveryService.enqueue({ sensitive: true, channel: "customer", to: user.email, subject: rendered.subject, html: rendered.html, text: rendered.text });

    logger.info("Customer account setup invite sent", { tenantUserId: user.id, customerId: customer.id });
  },

  /**
   * Round-2 gap-fix (§26.3 "Reset Password", extended to Customer Users) —
   * admin-initiated, works for an already-active Customer User, called by
   * customer-users.service.ts. Reuses the same reset-token machinery as
   * `forgotPassword` above — the only difference is the caller already has
   * the `Customer`/`TenantUser` rows in hand (no lookup-by-email needed).
   */
  async issueAdminPasswordReset(customer: Customer, user: TenantUser): Promise<void> {
    const ds = await tenantConnectionManager.getConnection(customer);
    const token = randomBytes(32).toString("hex");
    user.resetTokenHash = hashToken(token);
    user.resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    await ds.getRepository(TenantUser).save(user);

    const resetUrl = `${env.CORS_ORIGIN}/portal/reset-password?token=${token}&customerCode=${encodeURIComponent(customer.code)}`;
    const rendered = await renderNotificationEmail(NOTIFICATION_EVENTS.PASSWORD_RESET, {
      recipientName: `${user.firstName} ${user.lastName}`,
      resetUrl,
      expiresInMinutes: String(Math.round(RESET_TOKEN_TTL_MS / 60000)),
    });
    await emailDeliveryService.enqueue({ sensitive: true, channel: "customer", to: user.email, subject: rendered.subject, html: rendered.html, text: rendered.text });

    logger.info("Admin-initiated customer password reset issued", { tenantUserId: user.id, customerId: customer.id });
  },

  /**
   * Round-2 gap-fix (New Gap 12) — the tenant-side counterpart to
   * auth.service.ts's `resetPassword`. Takes `customerCode` for the same
   * reason `forgotPassword` does: the reset-token hash alone doesn't say
   * which tenant store to look in.
   */
  async resetPassword(customerCode: string, token: string, newPassword: string): Promise<void> {
    const customer = await AppDataSource.getRepository(Customer).findOneBy({ code: customerCode });
    if (!customer) throw AppError.badRequest("INVALID_RESET_TOKEN", "This reset link is invalid or has expired");
    const ds = await tenantConnectionManager.getConnection(customer);

    const tokenHash = hashToken(token);
    const user = await ds.getRepository(TenantUser).findOne({ where: { resetTokenHash: tokenHash } });

    if (!user || !user.resetTokenExpiresAt || user.resetTokenExpiresAt.getTime() < Date.now()) {
      throw AppError.badRequest("INVALID_RESET_TOKEN", "This reset link is invalid or has expired");
    }

    user.passwordHash = await hashPassword(newPassword);
    user.resetTokenHash = null;
    user.resetTokenExpiresAt = null;
    user.tokenVersion += 1; // invalidate every existing session

    // Same trust boundary as auth.service.ts's `resetPassword`: proving
    // mailbox ownership via a valid, unexpired token also clears a
    // "locked" account and its failed-attempt counter, and (Round-3
    // gap-fix) completes a "pending" account-setup invite the same way.
    if (user.status === "pending" || user.status === "locked") {
      user.status = "active";
    }
    user.failedLoginAttempts = 0;
    user.lockedAt = null;

    await ds.getRepository(TenantUser).save(user);

    logger.info("Customer password reset completed", { tenantUserId: user.id, customerId: customer.id });
  },
};
