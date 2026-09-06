/** Mirrors backend/src/modules/users/users.types.ts's UserDto. */
export interface UserDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  status: "active" | "inactive" | "locked";
  role: { id: string; name: string };
  lastLogin: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Role {
  id: string;
  name: string;
  description: string | null;
  status: "active" | "inactive";
}
