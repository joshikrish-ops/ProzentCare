import { AppDataSource } from "../../database/data-source";
import { AppError } from "../../utils/AppError";
import { PaginatedResult, PaginationQuery, buildPaginatedResult } from "../../utils/pagination";
import { SeedTombstone } from "../../entities/master/SeedTombstone";
import { tombstoneSeed } from "../../utils/seed";
import { User } from "../../entities/master/User";
import { SupportGroup } from "../../entities/master/SupportGroup";
import { SupportGroupMember } from "../../entities/master/SupportGroupMember";
import { supportGroupsRepository } from "./support-groups.repository";
import { supportLevelsRepository } from "../support-levels/support-levels.module";
import {
  AddSupportGroupMemberInput,
  CreateSupportGroupInput,
  SupportGroupDetailDto,
  SupportGroupDto,
  SupportGroupMemberDto,
  UpdateSupportGroupInput,
} from "./support-groups.types";

function toDto(group: SupportGroup, memberCounts: Map<string, number>): SupportGroupDto {
  return {
    id: group.id,
    name: group.name,
    description: group.description ?? null,
    supportLevelId: group.supportLevel.id,
    supportLevelName: group.supportLevel.name,
    supportLevelCode: group.supportLevel.code,
    status: group.status,
    memberCount: memberCounts.get(group.id) ?? 0,
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
  };
}

function toMemberDto(member: SupportGroupMember): SupportGroupMemberDto {
  return {
    id: member.id,
    userId: member.user.id,
    userName: `${member.user.firstName} ${member.user.lastName}`,
    userEmail: member.user.email,
    role: member.role,
    createdAt: member.createdAt,
  };
}

/**
 * Phase 2 PRD — Support Group CRUD + membership (development plan §2
 * Sprint 19). No evaluation logic lives here — this module only manages
 * who's on which team at which support level; Sprint 25's escalation
 * evaluator is what actually reads `SupportGroupMember` rows to route a
 * ticket.
 */
export const supportGroupsService = {
  /** Sprint 24 (L1/L2/L3) — see `supportGroupsRepository.listAssignableUsers`'s doc comment. */
  async listAssignableUsers(): Promise<{ id: string; name: string; roleName: string }[]> {
    const users = await supportGroupsRepository.listAssignableUsers();
    return users.map((u) => ({ id: u.id, name: `${u.firstName} ${u.lastName}`, roleName: u.role.name }));
  },

  async list(query: PaginationQuery): Promise<PaginatedResult<SupportGroupDto>> {
    const [{ items, total }, memberCounts] = await Promise.all([
      supportGroupsRepository.list(query),
      supportGroupsRepository.memberCountsByGroup(),
    ]);
    return buildPaginatedResult(items.map((g) => toDto(g, memberCounts)), total, query.page, query.pageSize);
  },

  async getById(id: string): Promise<SupportGroupDetailDto> {
    const group = await supportGroupsRepository.findById(id);
    if (!group) throw AppError.notFound("SUPPORT_GROUP_NOT_FOUND", "Support group not found");
    const [memberCount, members] = await Promise.all([
      supportGroupsRepository.memberCountForGroup(id),
      supportGroupsRepository.listMembers(id),
    ]);
    return {
      ...toDto(group, new Map([[id, memberCount]])),
      members: members.map(toMemberDto),
    };
  },

  async create(input: CreateSupportGroupInput): Promise<SupportGroupDetailDto> {
    const existing = await supportGroupsRepository.findByName(input.name);
    if (existing) throw AppError.conflict("SUPPORT_GROUP_NAME_EXISTS", "A support group with this name already exists");

    const supportLevel = await supportLevelsRepository.findById(input.supportLevelId);
    if (!supportLevel) throw AppError.badRequest("INVALID_SUPPORT_LEVEL", "Unknown support level id");

    const group = supportGroupsRepository.repo().create({
      name: input.name,
      description: input.description ?? null,
      supportLevel,
      status: "active",
    });
    const saved = await supportGroupsRepository.save(group);
    return supportGroupsService.getById(saved.id);
  },

  async update(id: string, input: UpdateSupportGroupInput): Promise<SupportGroupDetailDto> {
    const group = await supportGroupsRepository.findById(id);
    if (!group) throw AppError.notFound("SUPPORT_GROUP_NOT_FOUND", "Support group not found");

    if (input.name !== undefined && input.name !== group.name) {
      const existing = await supportGroupsRepository.findByName(input.name);
      if (existing) throw AppError.conflict("SUPPORT_GROUP_NAME_EXISTS", "A support group with this name already exists");
      group.name = input.name;
    }
    if (input.description !== undefined) group.description = input.description;
    if (input.supportLevelId !== undefined) {
      const supportLevel = await supportLevelsRepository.findById(input.supportLevelId);
      if (!supportLevel) throw AppError.badRequest("INVALID_SUPPORT_LEVEL", "Unknown support level id");
      group.supportLevel = supportLevel;
    }
    if (input.status !== undefined) group.status = input.status;

    await supportGroupsRepository.save(group);
    return supportGroupsService.getById(id);
  },

  async remove(id: string, actorId: string): Promise<void> {
    const group = await supportGroupsRepository.findById(id);
    if (!group) throw AppError.notFound("SUPPORT_GROUP_NOT_FOUND", "Support group not found");

    const key = group.name;
    await supportGroupsRepository.remove(group);

    const tombstoneRepo = AppDataSource.getRepository(SeedTombstone);
    await tombstoneSeed(tombstoneRepo, "support_group", key, actorId);
  },

  async addMember(groupId: string, input: AddSupportGroupMemberInput): Promise<SupportGroupMemberDto> {
    const group = await supportGroupsRepository.findById(groupId);
    if (!group) throw AppError.notFound("SUPPORT_GROUP_NOT_FOUND", "Support group not found");

    const user = await AppDataSource.getRepository(User).findOne({ where: { id: input.userId } });
    if (!user) throw AppError.badRequest("INVALID_USER", "Unknown user id");

    const existing = await supportGroupsRepository.findMember(groupId, input.userId);
    if (existing) throw AppError.conflict("SUPPORT_GROUP_MEMBER_EXISTS", "This user is already a member of the group");

    const member = supportGroupsRepository.memberRepo().create({
      supportGroup: group,
      user,
      role: input.role ?? "member",
    });
    const saved = await supportGroupsRepository.saveMember(member);
    saved.user = user;
    return toMemberDto(saved);
  },

  async removeMember(groupId: string, memberId: string): Promise<void> {
    const member = await supportGroupsRepository.findMemberById(groupId, memberId);
    if (!member) throw AppError.notFound("SUPPORT_GROUP_MEMBER_NOT_FOUND", "Support group member not found");
    await supportGroupsRepository.removeMember(member);
  },
};
