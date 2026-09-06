import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, UpdateDateColumn } from "typeorm";
import { Role } from "./Role";
import { UuidEntity } from "../common/UuidEntity";

export type UserStatus = "active" | "inactive" | "locked";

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
  @ManyToOne(() => Role, { eager: true, onDelete: "RESTRICT" })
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

  @Column({ name: "last_login", type: "timestamp", nullable: true })
  lastLogin?: Date | null;

  /**
   * Bumped on password change / "log out everywhere" so previously issued
   * JWTs stop verifying without needing a server-side token blacklist.
   */
  @Column({ name: "token_version", default: 0 })
  tokenVersion!: number;

  @Column({ name: "reset_token_hash", type: "varchar", length: 255, nullable: true })
  resetTokenHash?: string | null;

  @Column({ name: "reset_token_expires_at", type: "timestamp", nullable: true })
  resetTokenExpiresAt?: Date | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
