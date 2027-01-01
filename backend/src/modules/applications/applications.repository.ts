import { AppDataSource } from "../../database/data-source";
import { Application } from "../../entities/master/Application";
import { ApplicationModule } from "../../entities/master/ApplicationModule";
import { PaginationQuery } from "../../utils/pagination";

const ALLOWED_SORT_COLUMNS = new Set(["name", "code", "status", "createdAt", "updatedAt"]);

export const applicationsRepository = {
  repo: () => AppDataSource.getRepository(Application),

  /** See users.repository.ts for the LOWER()-search / property-vs-column-name portability notes (§1.9) this mirrors. */
  async list(query: PaginationQuery) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "createdAt";
    const qb = applicationsRepository.repo().createQueryBuilder("application");

    if (query.search) {
      qb.andWhere("(LOWER(application.name) LIKE LOWER(:search) OR LOWER(application.code) LIKE LOWER(:search))", {
        search: `%${query.search}%`,
      });
    }

    qb.orderBy(`application.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  findById(id: string) {
    return applicationsRepository.repo().findOne({ where: { id } });
  },

  findByCode(code: string) {
    return applicationsRepository.repo().findOne({ where: { code } });
  },

  /** Used by the service before a delete, to turn the FK's RESTRICT into a clean AppError instead of a raw DB constraint error — see applications.service.ts. */
  countModules(applicationId: string) {
    return AppDataSource.getRepository(ApplicationModule).count({ where: { application: { id: applicationId } } });
  },

  save(application: Application) {
    return applicationsRepository.repo().save(application);
  },

  async remove(application: Application) {
    await applicationsRepository.repo().remove(application);
  },
};
