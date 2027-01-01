import { AppDataSource } from "../../database/data-source";
import { EscalationRule } from "../../entities/master/EscalationRule";
import { PaginationQuery } from "../../utils/pagination";

const ALLOWED_SORT_COLUMNS = new Set(["name", "triggerType", "isActive", "createdAt", "updatedAt"]);

const RELATIONS = { slaPolicy: true, fromSupportLevel: true, targetSupportGroup: true } as const;

export const escalationRulesRepository = {
  repo: () => AppDataSource.getRepository(EscalationRule),

  async list(query: PaginationQuery) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "createdAt";
    const qb = escalationRulesRepository
      .repo()
      .createQueryBuilder("rule")
      .leftJoinAndSelect("rule.slaPolicy", "slaPolicy")
      .leftJoinAndSelect("rule.fromSupportLevel", "fromSupportLevel")
      .leftJoinAndSelect("rule.targetSupportGroup", "targetSupportGroup");

    if (query.search) {
      qb.andWhere("LOWER(rule.name) LIKE LOWER(:search)", { search: `%${query.search}%` });
    }

    qb.orderBy(`rule.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  findById(id: string) {
    return escalationRulesRepository.repo().findOne({ where: { id }, relations: RELATIONS });
  },

  findByName(name: string) {
    return escalationRulesRepository.repo().findOne({ where: { name } });
  },

  save(rule: EscalationRule) {
    return escalationRulesRepository.repo().save(rule);
  },

  async remove(rule: EscalationRule) {
    await escalationRulesRepository.repo().remove(rule);
  },
};
