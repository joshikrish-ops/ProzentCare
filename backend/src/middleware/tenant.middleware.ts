import { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError";
import { asyncHandler } from "../utils/asyncHandler";
import { customersRepository } from "../modules/customers/customers.repository";
import { tenantConnectionManager } from "../database/tenant-connection-manager";

/**
 * The `tenant` link in the `auth → tenant → permission` middleware chain
 * (dev-standards; the comment in users.routes.ts has been pointing at this
 * file since Sprint 2). Mounted on every `/customers/:customerId/...`
 * nested route — loads the customer, confirms its tenant store is actually
 * ready, and attaches `req.customer`/`req.tenantDataSource` so downstream
 * controllers never resolve a tenant connection themselves.
 */
export const resolveTenant = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const customer = await customersRepository.findById(req.params.customerId);
  if (!customer) throw AppError.notFound("CUSTOMER_NOT_FOUND", "Customer not found");

  req.customer = customer;
  req.tenantDataSource = await tenantConnectionManager.getConnection(customer);
  next();
});
