import { SupportGroupStatus } from "../../entities/master/SupportGroup";
import { SupportGroupMemberRole } from "../../entities/master/SupportGroupMember";

export interface SupportGroupDto {
  id: string;
  name: string;
  description: string | null;
  supportLevelId: string;
  supportLevelName: string;
  supportLevelCode: string;
  status: SupportGroupStatus;
  memberCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface SupportGroupMemberDto {
  id: string;
  userId: string;
  userName: string;
  userEmail: string;
  role: SupportGroupMemberRole;
  createdAt: Date;
}

/** `GET /support-groups/:id` — the list row plus its member roster, for the group detail/edit screen (Sprint 24's UI). */
export interface SupportGroupDetailDto extends SupportGroupDto {
  members: SupportGroupMemberDto[];
}

export interface CreateSupportGroupInput {
  name: string;
  description?: string;
  supportLevelId: string;
}

export interface UpdateSupportGroupInput {
  name?: string;
  description?: string;
  supportLevelId?: string;
  status?: SupportGroupStatus;
}

export interface AddSupportGroupMemberInput {
  userId: string;
  role?: SupportGroupMemberRole;
}
