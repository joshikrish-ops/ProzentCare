import { UserStatus } from "../../entities/master/User";

export interface CreateUserInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  roleId: string;
  /** Omit to create the user in "pending" status with an emailed account-setup link instead of a password set here — see users.service.ts's `create`. */
  password?: string;
}

export interface UpdateUserInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
  roleId?: string;
}

export interface UpdateUserStatusInput {
  status: UserStatus;
}

export interface UserDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  status: UserStatus;
  /** PRD gap-fix (§7) — null unless `status === "locked"`; when to show "Locked since…" in the UI. */
  lockedAt: Date | null;
  role: { id: string; name: string };
  lastLogin: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
