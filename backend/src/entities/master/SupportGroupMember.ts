import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, Unique } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { SupportGroup } from "./SupportGroup";
import { User } from "./User";
import { RESTRICT_ON_DELETE } from "../common/columnTypes";

export type SupportGroupMemberRole = "member" | "lead";

/**
 * Phase 2 PRD — join table between `SupportGroup` and the vendor `User`
 * assigned to it, mirroring `RolePermission`'s join-table shape
 * (`@Unique` on the pair, `CASCADE` from the "owning" side). `CASCADE` on
 * `supportGroup` (deleting a group removes its memberships) but
 * `RESTRICT_ON_DELETE` on `user` (same reasoning as `Role`'s own
 * `RESTRICT_ON_DELETE` from `User` — a membership row is exactly the kind
 * of "deeper" reference that silently disappearing would be a bug, not a
 * convenience; an admin must remove the membership before deleting the
 * user, not the other way around).
 */
@Entity("support_group_members")
@Unique(["supportGroup", "user"])
export class SupportGroupMember extends UuidEntity {
  @ManyToOne(() => SupportGroup, { onDelete: "CASCADE" })
  @JoinColumn({ name: "support_group_id" })
  supportGroup!: SupportGroup;

  @ManyToOne(() => User, { onDelete: RESTRICT_ON_DELETE })
  @JoinColumn({ name: "user_id" })
  user!: User;

  @Column({ default: "member" })
  role!: SupportGroupMemberRole;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
