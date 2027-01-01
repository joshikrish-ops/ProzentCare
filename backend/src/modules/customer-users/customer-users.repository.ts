import { DataSource } from "typeorm";
import { TenantUser } from "../../entities/tenant/TenantUser";
import { PaginationQuery } from "../../utils/pagination";

const ALLOWED_SORT_COLUMNS = new Set(["firstName", "lastName", "email", "role", "status", "createdAt", "updatedAt"]);

/**
 * Unlike users.repository.ts/customers.repository.ts, every function here
 * takes the tenant `DataSource` as its first argument instead of importing
 * a fixed one at module load — there is no single fixed connection for
 * this entity. `req.tenantDataSource`, resolved per-request by
 * middleware/tenant.middleware.ts, is what gets passed in from the
 * controller (development plan §1.1).
 */
export const customerUsersRepository = {
  repo: (ds: DataSource) => ds.getRepository(TenantUser),

  async list(ds: DataSource, query: PaginationQuery) {
    const sortBy = ALLOWED_SORT_COLUMNS.has(query.sortBy ?? "") ? query.sortBy! : "createdAt";
    const qb = customerUsersRepository.repo(ds).createQueryBuilder("tenant_user");

    if (query.search) {
      qb.andWhere(
        "(LOWER(tenant_user.first_name) LIKE LOWER(:search) OR LOWER(tenant_user.last_name) LIKE LOWER(:search) OR LOWER(tenant_user.email) LIKE LOWER(:search))",
        { search: `%${query.search}%` },
      );
    }

    qb.orderBy(`tenant_user.${sortBy}`, query.sortDir)
      .skip((query.page - 1) * query.pageSize)
      .take(query.pageSize);

    const [items, total] = await qb.getManyAndCount();
    return { items, total };
  },

  findById(ds: DataSource, id: string) {
    return customerUsersRepository.repo(ds).findOne({ where: { id } });
  },

  findByEmail(ds: DataSource, email: string) {
    return customerUsersRepository.repo(ds).findOne({ where: { email } });
  },

  save(ds: DataSource, user: TenantUser) {
    return customerUsersRepository.repo(ds).save(user);
  },

  async remove(ds: DataSource, user: TenantUser) {
    await customerUsersRepository.repo(ds).remove(user);
  },
};
