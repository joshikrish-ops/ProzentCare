import { NextFunction, Request, Response } from "express";
import { AppDataSource } from "../database/data-source";
import { Customer } from "../entities/master/Customer";
import { TenantUser } from "../entities/tenant/TenantUser";
import { tenantConnectionManager } from "../database/tenant-connection-manager";
import { AppError } from "../utils/AppError";
import { asyncHandler } from "../utils/asyncHandler";
import { verifyTenantAccessToken } from "../utils/jwt";

/**
 * The customer-portal counterpart to middleware/auth.middleware.ts's
 * `authenticate` — verifies a tenant JWT (see utils/jwt.ts's
 * `TenantAccessTokenPayload`), resolves the customer + tenant connection,
 * and loads the TenantUser, all in one place so `modules/tickets/*` never
 * touches a token or a tenant connection directly.
 *
 * This also folds in what middleware/tenant.middleware.ts does for the
 * vendor-side nested routes (`req.customer`/`req.tenantDataSource`) — but
 * resolved from the token's `customerId` instead of a `:customerId` URL
 * param, since `/tickets` (PRD §42) is not nested under `/customers/:id`.
 */
export const authenticateTenant = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    throw AppError.unauthorized("MISSING_TOKEN", "Authorization header is missing or malformed");
  }

  const token = header.slice("Bearer ".length);

  let payload;
  try {
    payload = verifyTenantAccessToken(token);
  } catch {
    throw AppError.unauthorized("INVALID_TOKEN", "Access token is invalid or expired");
  }

  const customer = await AppDataSource.getRepository(Customer).findOne({ where: { id: payload.customerId } });
  if (!customer) throw AppError.unauthorized("CUSTOMER_NOT_FOUND", "Customer no longer exists");
  if (customer.status !== "active") throw AppError.forbidden("CUSTOMER_INACTIVE", "This account is not active");
  if (customer.provisioningStatus !== "provisioned") {
    throw AppError.forbidden("TENANT_NOT_PROVISIONED", "This customer's tenant store is not ready");
  }

  const tenantDataSource = await tenantConnectionManager.getConnection(customer);
  const tenantUser = await tenantDataSource.getRepository(TenantUser).findOne({ where: { id: payload.sub } });
  if (!tenantUser) throw AppError.unauthorized("USER_NOT_FOUND", "User no longer exists");
  if (tenantUser.status !== "active") throw AppError.forbidden("USER_INACTIVE", "This account is not active");
  if (tenantUser.tokenVersion !== payload.tokenVersion) {
    throw AppError.unauthorized("TOKEN_REVOKED", "This session has been revoked, please log in again");
  }

  req.customer = customer;
  req.tenantDataSource = tenantDataSource;
  req.tenantUser = {
    id: tenantUser.id,
    firstName: tenantUser.firstName,
    lastName: tenantUser.lastName,
    email: tenantUser.email,
    phone: tenantUser.phone ?? null,
    role: tenantUser.role,
    customerId: customer.id,
    customerName: customer.name,
  };

  next();
});
// Lets config/openapi.ts document which kind of token a route needs.
Object.assign(authenticateTenant, { openapi: { auth: "customer" as const } });
