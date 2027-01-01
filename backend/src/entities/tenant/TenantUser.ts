import { Column, CreateDateColumn, Entity, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE } from "../common/columnTypes";

export type TenantUserRole = "customer_admin" | "customer_user";
/**
 * "pending" added for the customer-portal self-service invite flow (Round-3
 * gap-fix — see customer-users.service.ts's `create`/`resendInvite` and
 * customerAuth.service.ts's `issueAccountSetupInvite`) — the tenant-side
 * counterpart to entities/master/User.ts's identical "pending" status. No
 * migration needed: `status` is a plain `varchar` column (InitTenant.ts),
 * so a new allowed application-level value doesn't change the schema.
 */
export type TenantUserStatus = "active" | "inactive" | "locked" | "pending";

/**
 * A customer's own users (Customer Administrator, Customer User) — lives in
 * that customer's tenant store, one table per tenant, NOT in the master
 * `users` table (which is vendor-only — see entities/master/User.ts).
 * Development plan §1.1.
 *
 * Deliberate simplification for Sprint 3: `role` is a plain two-value
 * string column, not a foreign key into a `roles`/`permissions` table like
 * the master store's RBAC. Duplicating the full master-store RBAC schema
 * into every tenant store is real complexity this sprint doesn't need yet
 * — tenant users don't log in or hit any permission-checked endpoint until
 * ticket creation (Sprint 5) gives them something to do. When that lands,
 * this column is what a tenant-side auth/permission layer would key off;
 * revisit whether it still needs to grow into real tenant-scoped RBAC
 * tables at that point rather than before.
 *
 * Sprint 5 resolution: tenant users DO now log in (`POST
 * /auth/customer-login` — modules/auth/customerAuth.*), so `tokenVersion`
 * was added below for the same "logout revokes every outstanding session"
 * behavior master-store `User` has (auth.service.ts). `role` stayed exactly
 * as it was — Sprint 5's own scope (ticket create/view/attach) doesn't
 * distinguish customer_admin from customer_user at all, so introducing real
 * tenant RBAC tables now would be complexity with no consumer yet. Revisit
 * if/when a Sprint 6+ capability actually needs the two roles to differ.
 */
@Entity("users")
export class TenantUser extends UuidEntity {
  @Column({ name: "first_name" })
  firstName!: string;

  @Column({ name: "last_name" })
  lastName!: string;

  @Column({ unique: true })
  email!: string;

  @Column({ type: "varchar", nullable: true })
  phone?: string | null;

  @Column({ name: "password_hash" })
  passwordHash!: string;

  @Column({ default: "customer_user" })
  role!: TenantUserRole;

  @Column({ default: "active" })
  status!: TenantUserStatus;

  @Column({ name: "last_login", type: DATETIME_COLUMN_TYPE, nullable: true })
  lastLogin?: Date | null;

  /** Bumped on logout (and password reset, once tenant users get one) to invalidate every outstanding refresh token at once — see customerAuth.service.ts and auth.service.ts's identical vendor-side pattern. */
  @Column({ name: "token_version", type: "int", default: 0 })
  tokenVersion!: number;

  /**
   * PRD gap-fix (§7 "Account lock after repeated failures") — the tenant-side
   * counterpart to entities/master/User.ts's identical pair, enforced by
   * customerAuth.service.ts's `login`.
   */
  @Column({ name: "failed_login_attempts", default: 0 })
  failedLoginAttempts!: number;

  @Column({ name: "locked_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  lockedAt?: Date | null;

  /**
   * Round-2 gap-fix (§8 "Forgot/reset password") — closes a limitation
   * documented right here since Round 1: there was no forgot/reset-password
   * infrastructure at all for TenantUser, so a customer user had no
   * self-service recovery path and no admin-initiated reset either. Same
   * hash/TTL machinery as entities/master/User.ts's identical pair —
   * customerAuth.service.ts's `forgotPassword`/`resetPassword` mirror
   * auth.service.ts's vendor-side methods exactly.
   */
  @Column({ name: "reset_token_hash", type: "varchar", length: 255, nullable: true })
  resetTokenHash?: string | null;

  @Column({ name: "reset_token_expires_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  resetTokenExpiresAt?: Date | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
