import { AppDataSource } from "../../database/data-source";
import { ApplicationModule } from "../../entities/master/ApplicationModule";
import { PaginationQuery } from "../../utils/pagination";

const ALLOWED_SORT_COLUMNS = new Set(["name", "code", "status", "createdAt", "updatedAt"]);

export const applicationModulesRepository = {
  repo: () => AppDataSource.getRepository(ApplicationModule),

  async list(applicationId: string, query: PaginationQuery) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "createdAt";
    // `leftJoinAndSelect` is required, not just `where`, for the same
    // reason `findById` below needs `relations: [...]` — a bare join
    // *condition* doesn't populate `module.application` on the result,
    // and toDto() needs `module.application.id`.
    const qb = applicationModulesRepository
      .repo()
      .createQueryBuilder("module")
      .leftJoinAndSelect("module.application", "application")
      .where("module.application_id = :applicationId", { applicationId });

    if (query.search) {
      qb.andWhere("(LOWER(module.name) LIKE LOWER(:search) OR LOWER(module.code) LIKE LOWER(:search))", {
        search: `%${query.search}%`,
      });
    }

    qb.orderBy(`module.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  // `relations: ["application"]` is required here, not optional: a `where`
  // filter on a relation (`application: { id: applicationId }`) only adds
  // a join *condition* for filtering — it does NOT populate that relation
  // on the returned entity. Without this, `module.application` comes back
  // `undefined` and toDto()'s `module.application.id` throws (found live
  // while testing Sprint 4's create-module flow end to end).
  findById(applicationId: string, id: string) {
    return applicationModulesRepository
      .repo()
      .findOne({ where: { id, application: { id: applicationId } }, relations: ["application"] });
  },

  /** Uniqueness is scoped to the application — see the composite index on ApplicationModule.ts. */
  findByCode(applicationId: string, code: string) {
    return applicationModulesRepository.repo().findOne({ where: { code, application: { id: applicationId } } });
  },

  save(module: ApplicationModule) {
    return applicationModulesRepository.repo().save(module);
  },

  async remove(module: ApplicationModule) {
    await applicationModulesRepository.repo().remove(module);
  },
};
