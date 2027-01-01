import { AppDataSource } from "../../database/data-source";
import { SupportGroup } from "../../entities/master/SupportGroup";
import { SupportGroupMember } from "../../entities/master/SupportGroupMember";
import { User } from "../../entities/master/User";
import { PaginationQuery } from "../../utils/pagination";
import { ASSIGNABLE_ROLE_NAMES } from "../tickets/referenceLookup";

const ALLOWED_SORT_COLUMNS = new Set(["name", "status", "createdAt", "updatedAt"]);

export const supportGroupsRepository = {
  repo: () => AppDataSource.getRepository(SupportGroup),
  memberRepo: () => AppDataSource.getRepository(SupportGroupMember),

  /** Mirrors applications.repository.ts's list() shape (LOWER() search / property-vs-column portability, §1.9) with an added `leftJoinAndSelect` for `supportLevel`, since the list DTO needs its name/code without an N+1. */
  async list(query: PaginationQuery) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "createdAt";
    const qb = supportGroupsRepository
      .repo()
      .createQueryBuilder("group")
      .leftJoinAndSelect("group.supportLevel", "supportLevel");

    if (query.search) {
      qb.andWhere("LOWER(group.name) LIKE LOWER(:search)", { search: `%${query.search}%` });
    }

    qb.orderBy(`group.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  findById(id: string) {
    return supportGroupsRepository.repo().findOne({ where: { id }, relations: { supportLevel: true } });
  },

  findByName(name: string) {
    return supportGroupsRepository.repo().findOne({ where: { name } });
  },

  /** Same "one query, not N+1" shape as roles.repository.ts's `permissionCountsByRole`. */
  async memberCountsByGroup(): Promise<Map<string, number>> {
    const rows = await supportGroupsRepository
      .memberRepo()
      .createQueryBuilder("m")
      .leftJoin("m.supportGroup", "group")
      .select("group.id", "groupId")
      .addSelect("COUNT(*)", "count")
      .groupBy("group.id")
      .getRawMany<{ groupId: string; count: string }>();
    return new Map(rows.map((r) => [r.groupId, Number(r.count)]));
  },

  memberCountForGroup(groupId: string) {
    return supportGroupsRepository.memberRepo().count({ where: { supportGroup: { id: groupId } } });
  },

  listMembers(groupId: string) {
    return supportGroupsRepository
      .memberRepo()
      .find({ where: { supportGroup: { id: groupId } }, relations: { user: true }, order: { createdAt: "ASC" } });
  },

  findMember(groupId: string, userId: string) {
    return supportGroupsRepository
      .memberRepo()
      .findOne({ where: { supportGroup: { id: groupId }, user: { id: userId } }, relations: { user: true } });
  },

  findMemberById(groupId: string, memberId: string) {
    return supportGroupsRepository
      .memberRepo()
      .findOne({ where: { id: memberId, supportGroup: { id: groupId } }, relations: { user: true } });
  },

  saveMember(member: SupportGroupMember) {
    return supportGroupsRepository.memberRepo().save(member);
  },

  async removeMember(member: SupportGroupMember) {
    await supportGroupsRepository.memberRepo().remove(member);
  },

  /**
   * Sprint 24 (L1/L2/L3) — the "add member" dialog's candidate dropdown on
   * the Support Groups admin UI. Reuses `ASSIGNABLE_ROLE_NAMES` (the same
   * "which vendor roles can actually work a ticket" set the Ticket Queue's
   * own assignment dropdown already filters to — see referenceLookup.ts)
   * rather than every active vendor user, since a Customer Administrator
   * has no reason to appear as a support-group member candidate either.
   */
  async listAssignableUsers(): Promise<User[]> {
    return AppDataSource.getRepository(User)
      .createQueryBuilder("user")
      .leftJoinAndSelect("user.role", "role")
      .where("user.status = :status", { status: "active" })
      .andWhere("role.name IN (:...names)", { names: [...ASSIGNABLE_ROLE_NAMES] })
      .orderBy("user.first_name", "ASC")
      .getMany();
  },

  save(group: SupportGroup) {
    return supportGroupsRepository.repo().save(group);
  },

  async remove(group: SupportGroup) {
    await supportGroupsRepository.repo().remove(group);
  },
};
