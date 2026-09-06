import { Column, CreateDateColumn, Entity, OneToMany } from "typeorm";
import { RolePermission } from "./RolePermission";
import { UuidEntity } from "../common/UuidEntity";

/**
 * PRD §36 `permissions` + §9 ("Do not hardcode role permissions in React
 * components or Node.js controllers"). `name` is the `module:action` style
 * string referenced everywhere else in this codebase as a string literal
 * type (see modules/*\/*.types.ts) — the literal union keeps
 * `requirePermission()` calls typo-checked at compile time while the table
 * itself stays fully data-driven for anything admin-configured at runtime.
 */
@Entity("permissions")
export class Permission extends UuidEntity {
  /** e.g. "TICKET_VIEW", "USER_CREATE" — PRD §9's example list. */
  @Column({ unique: true })
  name!: string;

  @Column({ type: "varchar", length: 500, nullable: true })
  description?: string | null;

  /** e.g. "ticket", "user" — groups permissions for an admin UI later. */
  @Column()
  module!: string;

  /** e.g. "view", "create", "update", "delete", "assign". */
  @Column()
  action!: string;

  @OneToMany(() => RolePermission, (rp) => rp.permission)
  rolePermissions?: RolePermission[];

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
