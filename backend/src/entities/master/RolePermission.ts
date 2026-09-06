import { Entity, ManyToOne, JoinColumn, Unique } from "typeorm";
import { Role } from "./Role";
import { Permission } from "./Permission";
import { UuidEntity } from "../common/UuidEntity";

/** PRD §36 `role_permissions` — the join table the deny-by-default resolver reads. */
@Entity("role_permissions")
@Unique(["role", "permission"])
export class RolePermission extends UuidEntity {
  @ManyToOne(() => Role, (role) => role.rolePermissions, { onDelete: "CASCADE" })
  @JoinColumn({ name: "role_id" })
  role!: Role;

  @ManyToOne(() => Permission, (permission) => permission.rolePermissions, { onDelete: "CASCADE" })
  @JoinColumn({ name: "permission_id" })
  permission!: Permission;
}
