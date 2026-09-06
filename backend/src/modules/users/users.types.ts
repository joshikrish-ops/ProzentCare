import { UserStatus } from "../../entities/master/User";

export interface CreateUserInput {
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  roleId: string;
  password: string;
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
  role: { id: string; name: string };
  lastLogin: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
