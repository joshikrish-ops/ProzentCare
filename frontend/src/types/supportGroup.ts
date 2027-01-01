/** Sprint 24 (L1/L2/L3) — mirrors backend/src/modules/support-groups/support-groups.types.ts. */

export type SupportGroupStatus = "active" | "inactive";
export type SupportGroupMemberRole = "member" | "lead";

export interface SupportGroupDto {
  id: string;
  name: string;
  description: string | null;
  supportLevelId: string;
  supportLevelName: string;
  supportLevelCode: string;
  status: SupportGroupStatus;
  memberCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SupportGroupMemberDto {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: SupportGroupMemberRole;
  createdAt: string;
}

/** `GET /support-groups/:id` — the list row plus its member roster, for the group detail/edit/manage screen. */
export interface SupportGroupDetailDto extends SupportGroupDto {
  members: SupportGroupMemberDto[];
}

/** `GET /support-groups/assignable-users` — candidates for the "add member" dropdown (same vendor-role filter as the Ticket Queue's own assignee dropdown). */
export interface SupportGroupAssignableUserDto {
  id: string;
  name: string;
  roleName: string;
}
