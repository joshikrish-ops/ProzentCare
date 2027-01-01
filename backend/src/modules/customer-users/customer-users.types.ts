import { TenantUserRole, TenantUserStatus } from "../../entities/tenant/TenantUser";

export interface CreateTenantUserInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  role: TenantUserRole;
  /**
   * Round-3 gap-fix (customer-portal self-service user management) —
   * optional, mirroring users.types.ts's `CreateUserInput`: omitting this
   * creates the user in "pending" status with an emailed account-setup
   * link instead of a password set here — see customer-users.service.ts's
   * `create`.
   */
  password?: string;
}

export interface UpdateTenantUserInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
  role?: TenantUserRole;
}

export interface UpdateTenantUserStatusInput {
  status: TenantUserStatus;
}

export interface TenantUserDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: TenantUserRole;
  status: TenantUserStatus;
  lastLogin: Date | null;
  /** Round-3 gap-fix — parity with users.types.ts's `UserDto.lockedAt`, so a "locked since" timestamp can be shown wherever this DTO is rendered. */
  lockedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
