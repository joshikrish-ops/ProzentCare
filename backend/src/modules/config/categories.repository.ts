import { AppDataSource } from "../../database/data-source";
import { Category } from "../../entities/master/Category";
import { PaginationQuery } from "../../utils/pagination";

const ALLOWED_SORT_COLUMNS = new Set(["name", "status", "createdAt", "updatedAt"]);

export const categoriesRepository = {
  repo: () => AppDataSource.getRepository(Category),

  async list(query: PaginationQuery) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "createdAt";
    const qb = categoriesRepository
      .repo()
      .createQueryBuilder("category")
      .leftJoinAndSelect("category.application", "application");

    if (query.search) {
      qb.andWhere("LOWER(category.name) LIKE LOWER(:search)", { search: `%${query.search}%` });
    }

    qb.orderBy(`category.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  findById(id: string) {
    return categoriesRepository.repo().findOne({ where: { id }, relations: ["application"] });
  },

  /**
   * Category uniqueness is scoped to its application (see Category.ts's
   * doc comment for why this is application code, not a DB constraint):
   * the same name is allowed to exist once per application, and once more
   * among the application-less ("unscoped") categories.
   */
  findByNameInScope(name: string, applicationId: string | null) {
    const qb = categoriesRepository
      .repo()
      .createQueryBuilder("category")
      .where("LOWER(category.name) = LOWER(:name)", { name });
    if (applicationId) {
      qb.andWhere("category.application_id = :applicationId", { applicationId });
    } else {
      qb.andWhere("category.application_id IS NULL");
    }
    return qb.getOne();
  },

  save(category: Category) {
    return categoriesRepository.repo().save(category);
  },

  async remove(category: Category) {
    await categoriesRepository.repo().remove(category);
  },
};
