import { AppError } from "../../utils/AppError";
import { hashPassword } from "../../utils/password";
import { buildPaginatedResult, PaginatedResult, PaginationQuery } from "../../utils/pagination";
import { usersRepository } from "./users.repository";
import { CreateUserInput, UpdateUserInput, UpdateUserStatusInput, UserDto } from "./users.types";
import { User } from "../../entities/master/User";
import { logger } from "../../config/logger";

function toDto(user: User): UserDto {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    phone: user.phone ?? null,
    status: user.status,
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

  async create(input: CreateUserInput, actorId: string): Promise<UserDto> {
    const existing = await usersRepository.findByEmail(input.email);
    if (existing) throw AppError.conflict("EMAIL_IN_USE", "A user with this email already exists");

    const user = usersRepository.repo().create({
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: input.phone ?? null,
      role: { id: input.roleId } as User["role"],
      passwordHash: await hashPassword(input.password),
      status: "active",
    });

    const saved = await usersRepository.save(user);
    const withRole = await usersRepository.findById(saved.id);
    logger.info("User created", { userId: saved.id, actorId });
    return toDto(withRole!);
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
