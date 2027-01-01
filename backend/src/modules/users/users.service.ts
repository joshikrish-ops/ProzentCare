import { randomBytes } from "node:crypto";
import { AppError } from "../../utils/AppError";
import { hashPassword } from "../../utils/password";
import { buildPaginatedResult, PaginatedResult, PaginationQuery } from "../../utils/pagination";
import { usersRepository } from "./users.repository";
import { CreateUserInput, UpdateUserInput, UpdateUserStatusInput, UserDto } from "./users.types";
import { User } from "../../entities/master/User";
import { authService } from "../auth/auth.service";
import { logger } from "../../config/logger";

function toDto(user: User): UserDto {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone ?? null,
    status: user.status,
    lockedAt: user.lockedAt ?? null,
    role: { id: user.role.id, name: user.role.name },
    lastLogin: user.lastLogin ?? null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

export const usersService = {
  async list(query: PaginationQuery): Promise<PaginatedResult<UserDto>> {
    const { items, total } = await usersRepository.list(query);
    return buildPaginatedResult(items.map(toDto), total, query.page, query.pageSize);
  },

  async getById(id: string): Promise<UserDto> {
    const user = await usersRepository.findById(id);
    if (!user) throw AppError.notFound("USER_NOT_FOUND", "User not found");
    return toDto(user);
  },

  /**
   * PRD gap-fix (§9 "Pending" status): omitting `password` creates the user
   * in "pending" status instead of "active", with an unusable random
   * password hash (never handed to anyone — login() already refuses any
   * password for a non-"active" account, so this is belt-and-suspenders,
   * not the actual gate) and an immediately emailed account-setup link
   * (auth.service.ts's `issueAccountSetupInvite`, the same reset-token
   * machinery "forgot password" uses). `resetPassword()` flips the account
   * to "active" once the admin's invitee actually sets a real password.
   */
  async create(input: CreateUserInput, actorId: string): Promise<UserDto> {
    const existing = await usersRepository.findByEmail(input.email);
    if (existing) throw AppError.conflict("EMAIL_IN_USE", "A user with this email already exists");

    const isInvite = !input.password;
    const user = usersRepository.repo().create({
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: input.phone ?? null,
      role: { id: input.roleId } as User["role"],
      passwordHash: await hashPassword(input.password ?? randomBytes(32).toString("hex")),
      status: isInvite ? "pending" : "active",
    });

    const saved = await usersRepository.save(user);
    const withRole = await usersRepository.findById(saved.id);
    logger.info("User created", { userId: saved.id, actorId, status: withRole!.status });

    if (isInvite) {
      await authService.issueAccountSetupInvite(withRole!);
    }

    return toDto(withRole!);
  },

  /** PRD gap-fix (§9): re-sends the account-setup email for a user still stuck in "pending" (their original link expired, or they lost it) — reuses the exact same invite the initial passwordless `create` sends. */
  async resendInvite(id: string, actorId: string): Promise<void> {
    const user = await usersRepository.findById(id);
    if (!user) throw AppError.notFound("USER_NOT_FOUND", "User not found");
    if (user.status !== "pending") {
      throw AppError.badRequest("USER_NOT_PENDING", "Only a user still awaiting account setup can be re-invited");
    }
    await authService.issueAccountSetupInvite(user);
    logger.info("Account setup invite resent", { userId: id, actorId });
  },

  /**
   * Round-2 gap-fix (§26.3 "Reset Password") — distinct from `resendInvite`
   * above, which only ever applies to a still-"pending" user who has never
   * had a password. This works for an already-active (or inactive/locked)
   * user, and reuses the exact same reset-token infrastructure via
   * `authService.issueAdminPasswordReset`.
   */
  async adminResetPassword(id: string, actorId: string): Promise<void> {
    const user = await usersRepository.findById(id);
    if (!user) throw AppError.notFound("USER_NOT_FOUND", "User not found");
    if (user.status === "pending") {
      throw AppError.badRequest("USER_PENDING", "This user hasn't set up their account yet — resend their setup invite instead");
    }
    await authService.issueAdminPasswordReset(user);
    logger.info("Admin password reset issued", { userId: id, actorId });
  },

  async update(id: string, input: UpdateUserInput, actorId: string): Promise<UserDto> {
    const user = await usersRepository.findById(id);
    if (!user) throw AppError.notFound("USER_NOT_FOUND", "User not found");

    if (input.firstName !== undefined) user.firstName = input.firstName;
    if (input.lastName !== undefined) user.lastName = input.lastName;
    if (input.phone !== undefined) user.phone = input.phone;
    if (input.roleId !== undefined) user.role = { id: input.roleId } as User["role"];

    const saved = await usersRepository.save(user);
    const withRole = await usersRepository.findById(saved.id);
    logger.info("User updated", { userId: id, actorId });
    return toDto(withRole!);
  },

  async updateStatus(id: string, input: UpdateUserStatusInput, actorId: string): Promise<UserDto> {
    const user = await usersRepository.findById(id);
    if (!user) throw AppError.notFound("USER_NOT_FOUND", "User not found");
    if (user.id === actorId && input.status !== "active") {
      throw AppError.badRequest("CANNOT_DEACTIVATE_SELF", "You cannot deactivate or lock your own account");
    }
    user.status = input.status;
    // PRD gap-fix (§7): see customer-users.service.ts's identical note — an
    // admin unlocking the account resets the counter that would otherwise
    // still be sitting at the lock threshold.
    if (input.status === "active") {
      user.failedLoginAttempts = 0;
      user.lockedAt = null;
    }
    const saved = await usersRepository.save(user);
    logger.info("User status changed", { userId: id, status: input.status, actorId });
    return toDto(saved);
  },

  async remove(id: string, actorId: string): Promise<void> {
    if (id === actorId) throw AppError.badRequest("CANNOT_DELETE_SELF", "You cannot delete your own account");
    const user = await usersRepository.findById(id);
    if (!user) throw AppError.notFound("USER_NOT_FOUND", "User not found");
    await usersRepository.remove(user);
    logger.info("User deleted", { userId: id, actorId });
  },
};
