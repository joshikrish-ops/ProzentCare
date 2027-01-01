import "express";
import { DataSource } from "typeorm";
import { Customer } from "../entities/master/Customer";

export interface AuthenticatedUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  roleId: string;
  roleName: string;
  permissions: Set<string>;
}

/**
 * A customer's own authenticated user (TenantUser, in that customer's
 * tenant store) — set by middleware/tenantAuth.middleware.ts on every
 * `/tickets/...` and `/auth/customer-*` route (Sprint 5). Deliberately not
 * `AuthenticatedUser`: there is no permission set (TenantUser.role is a
 * plain two-value string, not master-store RBAC — see TenantUser.ts), and
 * `customerId`/`customerName` are what every tenant-scoped query needs
 * instead of a `roleId`.
 */
export interface AuthenticatedTenantUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  /** PRD gap-fix (§25/§26 "Profile" screen). */
  phone: string | null;
  role: string;
  customerId: string;
  customerName: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      /**
       * Set by middleware/tenant.middleware.ts on any
       * `/customers/:customerId/...` route (vendor side, resolved from a URL
       * param), OR by middleware/tenantAuth.middleware.ts on any
       * `/tickets/...` route (customer side, resolved from the tenant JWT).
       * Whichever middleware set it, downstream code always gets a real
       * `Customer` and never resolves a tenant connection itself.
       */
      customer?: Customer;
      /** The resolved tenant connection for `req.customer` — see middleware/tenant.middleware.ts and middleware/tenantAuth.middleware.ts. */
      tenantDataSource?: DataSource;
      /** Set by middleware/tenantAuth.middleware.ts — the customer-portal counterpart to `req.user`. */
      tenantUser?: AuthenticatedTenantUser;
    }
  }
}
