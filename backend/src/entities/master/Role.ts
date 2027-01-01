import { Column, CreateDateColumn, Entity, OneToMany, UpdateDateColumn } from "typeorm";
import { RolePermission } from "./RolePermission";
import { UuidEntity } from "../common/UuidEntity";

/**
 * PRD §36 `roles`. Seeded defaults (Super Admin, Customer Administrator,
 * Customer User, Support Manager, Support Engineer, Read-Only User) come
 * from src/seeds — this table itself is intentionally unopinionated so an
 * admin can add roles later without a schema change.
 *
 * Only the vendor-side roles (Super Admin, Support Manager, Support
 * Engineer, Read-Only User) can log in until Sprint 3 provisions tenant
 * stores; Customer Administrator / Customer User are seeded now so
 * role_permissions can be assigned ahead of time, but no login path exists
 * for them yet (see entities/master/User.ts).
 */
@Entity("roles")
export class Role extends UuidEntity {
  @Column({ unique: true })
  name!: string;

  @Column({ type: "varchar", length: 500, nullable: true })
  description?: string | null;

  @Column({ default: "active" })
  status!: "active" | "inactive";

  /** Role & Permission Management gap-fix — see the AddRoleIsSystem migration's doc comment for what this flag protects and why. */
  @Column({ name: "is_system", default: false })
  isSystem!: boolean;

  @OneToMany(() => RolePermission, (rp) => rp.role)
  rolePermissions?: RolePermission[];

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
