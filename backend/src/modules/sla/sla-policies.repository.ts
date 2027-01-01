import { AppDataSource } from "../../database/data-source";
import { SlaPolicy } from "../../entities/master/SlaPolicy";
import { SlaPolicyVersion } from "../../entities/master/SlaPolicyVersion";
import { SlaPolicyRule } from "../../entities/master/SlaPolicyRule";
import { PaginationQuery } from "../../utils/pagination";

const ALLOWED_SORT_COLUMNS = new Set(["name", "isActive", "createdAt", "updatedAt"]);

const POLICY_RELATIONS = { customer: true, application: true, ticketType: true, severity: true } as const;

export const slaPoliciesRepository = {
  repo: () => AppDataSource.getRepository(SlaPolicy),
  versionRepo: () => AppDataSource.getRepository(SlaPolicyVersion),
  ruleRepo: () => AppDataSource.getRepository(SlaPolicyRule),

  async list(query: PaginationQuery) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "createdAt";
    const qb = slaPoliciesRepository
      .repo()
      .createQueryBuilder("policy")
      .leftJoinAndSelect("policy.customer", "customer")
      .leftJoinAndSelect("policy.application", "application")
      .leftJoinAndSelect("policy.ticketType", "ticketType")
      .leftJoinAndSelect("policy.severity", "severity");

    if (query.search) {
      qb.andWhere("LOWER(policy.name) LIKE LOWER(:search)", { search: `%${query.search}%` });
    }

    qb.orderBy(`policy.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  listActive() {
    return slaPoliciesRepository.repo().find({ where: { isActive: true }, relations: POLICY_RELATIONS });
  },

  findById(id: string) {
    return slaPoliciesRepository.repo().findOne({ where: { id }, relations: POLICY_RELATIONS });
  },

  /** Current-version numbers for every policy, one query rather than N+1 — same shape as `roles.repository.ts`'s `permissionCountsByRole`. */
  async currentVersionNumbers(): Promise<Map<string, number>> {
    const rows = await slaPoliciesRepository
      .versionRepo()
      .createQueryBuilder("v")
      .leftJoin("v.slaPolicy", "policy")
      .where("v.isCurrent = :isCurrent", { isCurrent: true })
      .select("policy.id", "policyId")
      .addSelect("v.versionNumber", "versionNumber")
      .getRawMany<{ policyId: string; versionNumber: number }>();
    return new Map(rows.map((r) => [r.policyId, Number(r.versionNumber)]));
  },

  findCurrentVersion(policyId: string) {
    return slaPoliciesRepository
      .versionRepo()
      .findOne({ where: { slaPolicy: { id: policyId }, isCurrent: true }, relations: { businessCalendar: true } });
  },

  listVersions(policyId: string) {
    return slaPoliciesRepository
      .versionRepo()
      .find({ where: { slaPolicy: { id: policyId } }, relations: { businessCalendar: true }, order: { versionNumber: "DESC" } });
  },

  listRulesForVersion(versionId: string) {
    return slaPoliciesRepository
      .ruleRepo()
      .find({ where: { slaPolicyVersion: { id: versionId } }, relations: { priority: true }, order: { createdAt: "ASC" } });
  },

  async nextVersionNumber(policyId: string): Promise<number> {
    const count = await slaPoliciesRepository.versionRepo().count({ where: { slaPolicy: { id: policyId } } });
    return count + 1;
  },

  /** Flips every existing version of a policy off `isCurrent` — called inside the same transaction that creates the new current version, so a policy is never briefly without (or with two) current versions. */
  clearCurrentVersion(policyId: string) {
    return slaPoliciesRepository.versionRepo().update({ slaPolicy: { id: policyId } }, { isCurrent: false });
  },

  save(policy: SlaPolicy) {
    return slaPoliciesRepository.repo().save(policy);
  },

  async remove(policy: SlaPolicy) {
    await slaPoliciesRepository.repo().remove(policy);
  },

  /** Creates a new version and its rules together, atomically, and demotes whatever was previously current — the one write path `sla-policies.service.ts`'s `createVersion` uses. */
  async createVersionWithRules(
    policyId: string,
    version: Partial<SlaPolicyVersion>,
    rules: Partial<SlaPolicyRule>[],
  ): Promise<SlaPolicyVersion> {
    return AppDataSource.transaction(async (manager) => {
      await manager.update(SlaPolicyVersion, { slaPolicy: { id: policyId } }, { isCurrent: false });
      const versionRepo = manager.getRepository(SlaPolicyVersion);
      const savedVersion = await versionRepo.save(versionRepo.create({ ...version, slaPolicy: { id: policyId } as SlaPolicy }));
      const ruleRepo = manager.getRepository(SlaPolicyRule);
      await ruleRepo.save(rules.map((r) => ruleRepo.create({ ...r, slaPolicyVersion: savedVersion })));
      return savedVersion;
    });
  },
};
