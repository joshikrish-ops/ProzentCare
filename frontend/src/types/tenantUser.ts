/** Mirrors backend/src/modules/customer-users/customer-users.types.ts's TenantUserDto. */
export interface TenantUserDto {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: "customer_admin" | "customer_user";
  /** Round-3 gap-fix — "pending" added for the new invite flow (Sprint 16). */
  status: "active" | "inactive" | "locked" | "pending";
  lastLogin: string | null;
  /** Round-3 gap-fix — mirrors backend's account-lockout tracking. */
  lockedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
