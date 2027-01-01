import { DataSource } from "typeorm";
import { randomBytes } from "node:crypto";
import { AppError } from "../../utils/AppError";
import { hashPassword } from "../../utils/password";
import { buildPaginatedResult, PaginatedResult, PaginationQuery } from "../../utils/pagination";
import { customerUsersRepository } from "./customer-users.repository";
import {
  CreateTenantUserInput,
  TenantUserDto,
  UpdateTenantUserInput,
  UpdateTenantUserStatusInput,
} from "./customer-users.types";
import { TenantUser } from "../../entities/tenant/TenantUser";
import { Customer } from "../../entities/master/Customer";
import { customerAuthService } from "../auth/customerAuth.service";
import { logger } from "../../config/logger";

function toDto(user: TenantUser): TenantUserDto {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone ?? null,
    role: user.role,
    status: user.status,
    lastLogin: user.lastLogin ?? null,
    lockedAt: user.lockedAt ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export const customerUsersService = {
  async list(ds: DataSource, query: PaginationQuery): Promise<PaginatedResult<TenantUserDto>> {
    const { items, total } = await customerUsersRepository.list(ds, query);
    return buildPaginatedResult(items.map(toDto), total, query.page, query.pageSize);
  },

  async getById(ds: DataSource, id: string): Promise<TenantUserDto> {
    const user = await customerUsersRepository.findById(ds, id);
    if (!user) throw AppError.notFound("CUSTOMER_USER_NOT_FOUND", "Customer user not found");
    return toDto(user);
  },

  /**
   * Round-3 gap-fix (customer-portal self-service user management) —
   * `customer` is now required (not just `ds`) so a passwordless invite can
   * be emailed via `customerAuthService.issueAccountSetupInvite`, which
   * needs the `Customer` row for its tenant-connection lookup and its
   * `customerCode` link parameter — same shape as `adminResetPassword`
   * below. Omitting `password` mirrors users.service.ts's `create`: the
   * user lands in "pending" status with an unusable random password hash
   * and an immediately emailed account-setup link.
   */
  async create(ds: DataSource, customer: Customer, input: CreateTenantUserInput, actorId: string): Promise<TenantUserDto> {
    const existing = await customerUsersRepository.findByEmail(ds, input.email);
    if (existing) throw AppError.conflict("EMAIL_IN_USE", "A user with this email already exists for this customer");

    const isInvite = !input.password;
    const user = customerUsersRepository.repo(ds).create({
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: input.phone ?? null,
      role: input.role,
      passwordHash: await hashPassword(input.password ?? randomBytes(32).toString("hex")),
      status: isInvite ? "pending" : "active",
    });

    const saved = await customerUsersRepository.save(ds, user);
    logger.info("Customer user created", { tenantUserId: saved.id, actorId, status: saved.status });

    if (isInvite) {
      await customerAuthService.issueAccountSetupInvite(customer, saved);
    }

    return toDto(saved);
  },

  /** Round-3 gap-fix — re-send the account-setup email for a user still stuck in "pending" (their original link expired, or they lost it), mirroring users.service.ts's `resendInvite`. */
  async resendInvite(ds: DataSource, customer: Customer, id: string, actorId: string): Promise<void> {
    const user = await customerUsersRepository.findById(ds, id);
    if (!user) throw AppError.notFound("CUSTOMER_USER_NOT_FOUND", "Customer user not found");
    if (user.status !== "pending") {
      throw AppError.badRequest("USER_NOT_PENDING", "Only a user still awaiting account setup can be re-invited");
    }
    await customerAuthService.issueAccountSetupInvite(customer, user);
    logger.info("Customer account setup invite resent", { tenantUserId: id, actorId });
  },

  async update(ds: DataSource, id: string, input: UpdateTenantUserInput, actorId: string): Promise<TenantUserDto> {
    const user = await customerUsersRepository.findById(ds, id);
    if (!user) throw AppError.notFound("CUSTOMER_USER_NOT_FOUND", "Customer user not found");

    if (input.firstName !== undefined) user.firstName = input.firstName;
    if (input.lastName !== undefined) user.lastName = input.lastName;
    if (input.phone !== undefined) user.phone = input.phone;
    if (input.role !== undefined) user.role = input.role;

    const saved = await customerUsersRepository.save(ds, user);
    logger.info("Customer user updated", { tenantUserId: id, actorId });
    return toDto(saved);
  },

  async updateStatus(
    ds: DataSource,
    id: string,
    input: UpdateTenantUserStatusInput,
    actorId: string,
  ): Promise<TenantUserDto> {
    const user = await customerUsersRepository.findById(ds, id);
    if (!user) throw AppError.notFound("CUSTOMER_USER_NOT_FOUND", "Customer user not found");
    // Round-3 gap-fix (customer-portal self-service) — mirrors
    // users.service.ts's identical self-protection check. Only meaningful
    // when the caller IS a TenantUser acting on the portal (a vendor admin's
    // `actorId` is a master-store User.id, which never matches a TenantUser
    // id, so this is a no-op on that path — see customer-users.controller.ts).
    if (user.id === actorId && input.status !== "active") {
      throw AppError.badRequest("CANNOT_DEACTIVATE_SELF", "You cannot deactivate or lock your own account");
    }
    user.status = input.status;
    // PRD gap-fix (§7): an admin manually unlocking the account also clears
    // the failed-attempt counter — otherwise a single further mistyped
    // password would immediately re-lock it, since the counter would still
    // be sitting at the threshold from before.
    if (input.status === "active") {
      user.failedLoginAttempts = 0;
      user.lockedAt = null;
    }
    const saved = await customerUsersRepository.save(ds, user);
    logger.info("Customer user status changed", { tenantUserId: id, status: input.status, actorId });
    return toDto(saved);
  },

  /**
   * Round-2 gap-fix (§26.3 "Reset Password", extended here for parity with
   * the vendor side's `usersService.adminResetPassword`) — an admin forcing
   * a password-reset email for an already-active Customer User. Reuses
   * `customerAuthService.issueAdminPasswordReset`, the same reset-token
   * machinery the customer portal's own "forgot password" uses.
   */
  async adminResetPassword(ds: DataSource, customer: Customer, id: string, actorId: string): Promise<void> {
    const user = await customerUsersRepository.findById(ds, id);
    if (!user) throw AppError.notFound("CUSTOMER_USER_NOT_FOUND", "Customer user not found");
    // Round-3 gap-fix — parity with users.service.ts's `adminResetPassword`:
    // a still-"pending" user has no password to reset yet, resend their
    // setup invite instead.
    if (user.status === "pending") {
      throw AppError.badRequest("USER_PENDING", "This user hasn't set up their account yet — resend their setup invite instead");
    }
    await customerAuthService.issueAdminPasswordReset(customer, user);
    logger.info("Admin-initiated customer user password reset issued", { tenantUserId: id, actorId });
  },

  async remove(ds: DataSource, id: string, actorId: string): Promise<void> {
    // Round-3 gap-fix (customer-portal self-service) — see updateStatus's identical note.
    if (id === actorId) throw AppError.badRequest("CANNOT_DELETE_SELF", "You cannot delete your own account");
    const user = await customerUsersRepository.findById(ds, id);
    if (!user) throw AppError.notFound("CUSTOMER_USER_NOT_FOUND", "Customer user not found");
    await customerUsersRepository.remove(ds, user);
    logger.info("Customer user deleted", { tenantUserId: id, actorId });
  },
};
