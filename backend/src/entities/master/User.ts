import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, UpdateDateColumn } from "typeorm";
import { Role } from "./Role";
import { UuidEntity } from "../common/UuidEntity";
import { DATETIME_COLUMN_TYPE, RESTRICT_ON_DELETE } from "../common/columnTypes";

/**
 * PRD gap-fix (§9): "pending" is a real 4th status now — an admin-created
 * user with no password set yet, mid account-setup (see auth.service.ts's
 * `resetPassword` for the "pending" -> "active" transition). "locked" was
 * already a type value before this fix but nothing ever set it — see
 * `FAILED_LOGIN_LOCK_THRESHOLD` in auth.service.ts.
 */
export type UserStatus = "active" | "inactive" | "locked" | "pending";

/**
 * Vendor-side users only (Super Admin, Support Manager, Support Engineer,
 * Read-Only User) — PRD §36 `users`, scoped down to the master store.
 *
 * This is a deliberate departure from the PRD's literal single-schema
 * `users` table (which also carries `customer_id` for customer-side
 * accounts): under the schema-per-tenant model each customer's own users
 * (Customer Administrator, Customer User) live in *that customer's* tenant
 * store instead, provisioned in Sprint 3 alongside the rest of the tenant
 * schema/database. See development plan §1.1. There is no `customerId`
 * column here because a row in this table, by definition, isn't scoped to
 * one customer.
 */
@Entity("users")
export class User extends UuidEntity {
  @ManyToOne(() => Role, { eager: true, onDelete: RESTRICT_ON_DELETE })
  @JoinColumn({ name: "role_id" })
  role!: Role;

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

  @Column({ default: "active" })
  status!: UserStatus;

  @Column({ name: "last_login", type: DATETIME_COLUMN_TYPE, nullable: true })
  lastLogin?: Date | null;

  /** PRD gap-fix (§7 "Account lock after repeated failures") — reset to 0 on every successful login; see auth.service.ts's `login`. */
  @Column({ name: "failed_login_attempts", default: 0 })
  failedLoginAttempts!: number;

  /** Set the moment `failedLoginAttempts` crosses the threshold; cleared whenever an admin (or the user, via reset-password) restores the account to "active". Kept distinct from `status === "locked"` only in that this timestamp is what a UI would show ("locked since…"); the status itself is what login/permission checks actually gate on. */
  @Column({ name: "locked_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  lockedAt?: Date | null;

  /**
   * Bumped on password change / "log out everywhere" so previously issued
   * JWTs stop verifying without needing a server-side token blacklist.
   */
  @Column({ name: "token_version", default: 0 })
  tokenVersion!: number;

  @Column({ name: "reset_token_hash", type: "varchar", length: 255, nullable: true })
  resetTokenHash?: string | null;

  @Column({ name: "reset_token_expires_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  resetTokenExpiresAt?: Date | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
