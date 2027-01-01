import { AppDataSource } from "../../database/data-source";
import { Customer } from "../../entities/master/Customer";
import { PaginationQuery } from "../../utils/pagination";

// Property names (camelCase), not DB column names — see users.repository.ts
// for why `.orderBy()` needs this distinction.
const ALLOWED_SORT_COLUMNS = new Set(["name", "code", "email", "status", "createdAt", "updatedAt"]);

export const customersRepository = {
  repo: () => AppDataSource.getRepository(Customer),

  async list(query: PaginationQuery) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "createdAt";
    const qb = customersRepository.repo().createQueryBuilder("customer");

    if (query.search) {
      qb.andWhere(
        "(LOWER(customer.name) LIKE LOWER(:search) OR LOWER(customer.code) LIKE LOWER(:search) OR LOWER(customer.email) LIKE LOWER(:search))",
        { search: `%${query.search}%` },
      );
    }

    qb.orderBy(`customer.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  findById(id: string) {
    return customersRepository.repo().findOne({ where: { id } });
  },

  findByCode(code: string) {
    return customersRepository.repo().findOne({ where: { code } });
  },

  save(customer: Customer) {
    return customersRepository.repo().save(customer);
  },

  async remove(customer: Customer) {
    await customersRepository.repo().remove(customer);
  },
};
