import { In } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { User } from "../../entities/master/User";
import { PaginationQuery } from "../../utils/pagination";

// Entity property names (camelCase) — TypeORM's query builder `.orderBy()`
// resolves "alias.propertyName" through entity metadata to find the real
// column, so this must be the property name, NOT the snake_case DB column
// name (unlike the raw SQL fragment in the WHERE clause below, which does
// need the real column name since it isn't resolved through metadata).
const ALLOWED_SORT_COLUMNS = new Set(["firstName", "lastName", "email", "status", "createdAt", "updatedAt"]);

export const usersRepository = {
  repo: () => AppDataSource.getRepository(User),

  /**
   * Portability note (§1.9): TypeORM's `ILike` operator is Postgres-only,
   * and plain `Like` is case-sensitive on Postgres but typically
   * case-insensitive on MySQL/MSSQL depending on collation — using either
   * one directly would make search behave differently per engine. Wrapping
   * both sides in `LOWER()` via the query builder gives identical behavior
   * on all three.
   */
  async list(query: PaginationQuery) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "createdAt";
    const qb = usersRepository.repo().createQueryBuilder("user").leftJoinAndSelect("user.role", "role");

    if (query.search) {
      qb.andWhere(
        "(LOWER(user.first_name) LIKE LOWER(:search) OR LOWER(user.last_name) LIKE LOWER(:search) OR LOWER(user.email) LIKE LOWER(:search))",
        { search: `%${query.search}%` },
      );
    }

    qb.orderBy(`user.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  findById(id: string) {
    return usersRepository.repo().findOne({ where: { id } });
  },

  /** Round-2 gap-fix (Tier 3 #6) — batch name resolution for a list of `createdBy`-style ids (e.g. `applications.service.ts`'s `list()`), so a page of results does one query instead of N. */
  findByIds(ids: string[]) {
    if (ids.length === 0) return Promise.resolve([]);
    return usersRepository.repo().findBy({ id: In(ids) });
  },

  findByEmail(email: string) {
    return usersRepository.repo().findOne({ where: { email } });
  },

  save(user: User) {
    return usersRepository.repo().save(user);
  },

  async remove(user: User) {
    await usersRepository.repo().remove(user);
  },
};
