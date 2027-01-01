import { AppError } from "../../utils/AppError";
import { buildPaginatedResult, PaginatedResult, PaginationQuery } from "../../utils/pagination";
import { customersRepository } from "./customers.repository";
import { CreateCustomerInput, CustomerDto, UpdateCustomerInput, UpdateCustomerStatusInput } from "./customers.types";
import { Customer } from "../../entities/master/Customer";
import { tenantConnectionManager, TenantConnectionManager } from "../../database/tenant-connection-manager";
import { logger } from "../../config/logger";

function toDto(customer: Customer): CustomerDto {
  return {
    id: customer.id,
    name: customer.name,
    code: customer.code,
    address: customer.address ?? null,
    country: customer.country ?? null,
    timezone: customer.timezone ?? null,
    email: customer.email,
    phone: customer.phone ?? null,
    status: customer.status,
    provisioningStatus: customer.provisioningStatus,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt,
  };
}

export const customersService = {
  async list(query: PaginationQuery): Promise<PaginatedResult<CustomerDto>> {
    const { items, total } = await customersRepository.list(query);
    return buildPaginatedResult(items.map(toDto), total, query.page, query.pageSize);
  },

  async getById(id: string): Promise<CustomerDto> {
    const customer = await customersRepository.findById(id);
    if (!customer) throw AppError.notFound("CUSTOMER_NOT_FOUND", "Customer not found");
    return toDto(customer);
  },

  /**
   * Creates the master `customers` row, then provisions its tenant store
   * (development plan §1.1, Sprint 3). These are two different connections
   * — there is no cross-store transaction to wrap them in (§1.9) — so this
   * is deliberately sequential with an explicit failure path:
   *
   *   1. Insert the customer row as `provisioningStatus: "pending"`.
   *   2. Provision the tenant schema/database + run tenant migrations.
   *   3a. Success → flip to `"provisioned"`, return normally.
   *   3b. Failure → flip to `"failed"` and KEEP the row (see
   *       entities/master/Customer.ts), then throw so the caller sees an
   *       error — the customer isn't silently left in a broken state the
   *       API reports as success.
   *
   * A `"failed"` customer can be cleaned up via `remove()` below (which
   * also best-effort drops any partially-created schema/database) or fixed
   * by a future retry-provisioning endpoint — not built in Sprint 3, since
   * delete-and-recreate covers the same recovery path for now.
   */
  async create(input: CreateCustomerInput, actorId: string): Promise<CustomerDto> {
    const existingCode = await customersRepository.findByCode(input.code);
    if (existingCode) throw AppError.conflict("CUSTOMER_CODE_IN_USE", "A customer with this code already exists");

    const tenantKey = TenantConnectionManager.tenantKeyForCode(input.code);
    const keyCollision = await customersRepository.repo().findOne({ where: { tenantKey } });
    if (keyCollision) {
      throw AppError.conflict(
        "CUSTOMER_CODE_IN_USE",
        "A customer with an equivalent code already exists (codes that differ only in case or punctuation collide)",
      );
    }

    let customer = customersRepository.repo().create({
      name: input.name,
      code: input.code,
      address: input.address ?? null,
      country: input.country ?? null,
      timezone: input.timezone ?? null,
      email: input.email,
      phone: input.phone ?? null,
      status: "active",
      tenantKey,
      provisioningStatus: "pending",
    });
    customer = await customersRepository.save(customer);

    try {
      await tenantConnectionManager.provisionTenant(customer);
      customer.provisioningStatus = "provisioned";
      customer = await customersRepository.save(customer);
      logger.info("Customer created and tenant store provisioned", { customerId: customer.id, tenantKey, actorId });
    } catch (err) {
      customer.provisioningStatus = "failed";
      await customersRepository.save(customer);
      logger.error("Tenant store provisioning failed", {
        customerId: customer.id,
        tenantKey,
        actorId,
        error: err instanceof Error ? err.message : err,
      });
      throw AppError.internal(
        "Customer was created but its tenant store could not be provisioned. It has been marked as failed — delete it and try again.",
      );
    }

    return toDto(customer);
  },

  /** `code` (and therefore `tenantKey`) is immutable — see Customer.ts. */
  async update(id: string, input: UpdateCustomerInput, actorId: string): Promise<CustomerDto> {
    const customer = await customersRepository.findById(id);
    if (!customer) throw AppError.notFound("CUSTOMER_NOT_FOUND", "Customer not found");

    if (input.name !== undefined) customer.name = input.name;
    if (input.address !== undefined) customer.address = input.address;
    if (input.country !== undefined) customer.country = input.country;
    if (input.timezone !== undefined) customer.timezone = input.timezone;
    if (input.email !== undefined) customer.email = input.email;
    if (input.phone !== undefined) customer.phone = input.phone;

    const saved = await customersRepository.save(customer);
    logger.info("Customer updated", { customerId: id, actorId });
    return toDto(saved);
  },

  async updateStatus(id: string, input: UpdateCustomerStatusInput, actorId: string): Promise<CustomerDto> {
    const customer = await customersRepository.findById(id);
    if (!customer) throw AppError.notFound("CUSTOMER_NOT_FOUND", "Customer not found");
    customer.status = input.status;
    const saved = await customersRepository.save(customer);
    logger.info("Customer status changed", { customerId: id, status: input.status, actorId });
    return toDto(saved);
  },

  /**
   * Deliberately narrow: only a customer whose tenant provisioning
   * `"failed"` can be deleted through this API. A successfully-provisioned
   * customer has real tenant data (or will) — there is no "delete a live
   * tenant store" path here, on purpose (see TenantConnectionManager.
   * dropTenantIfExists's doc comment). Use `updateStatus` to deactivate a
   * real customer instead.
   */
  async remove(id: string, actorId: string): Promise<void> {
    const customer = await customersRepository.findById(id);
    if (!customer) throw AppError.notFound("CUSTOMER_NOT_FOUND", "Customer not found");
    if (customer.provisioningStatus !== "failed") {
      throw AppError.conflict(
        "CUSTOMER_HAS_TENANT_DATA",
        "This customer's tenant store cannot be deleted through this API — deactivate the customer instead",
      );
    }
    await tenantConnectionManager.dropTenantIfExists(customer.tenantKey);
    await customersRepository.remove(customer);
    logger.info("Customer deleted (failed-provisioning cleanup)", { customerId: id, actorId });
  },
};
