/** Mirrors backend/src/modules/users/users.types.ts's UserDto. */
export interface UserDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  status: "active" | "inactive" | "locked" | "pending";
  /** PRD gap-fix (§7) — non-null only while `status === "locked"`. */
  lockedAt: string | null;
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
