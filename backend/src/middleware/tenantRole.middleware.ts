import { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError";
import { TenantUserRole } from "../entities/tenant/TenantUser";

/**
 * Round-3 gap-fix (customer-portal self-service user management) — the
 * tenant-side counterpart to middleware/permission.middleware.ts's
 * `requirePermission`. `TenantUser.role` is a plain two-value string, not
 * master-store RBAC (see TenantUser.ts's doc comment), so there is no
 * permission set to check — only a role equality check, e.g.
 * `requireTenantRole("customer_admin")` on every `/portal/users` route so a
 * plain Customer User can never manage their org's other accounts, matching
 * PRD §4's Role/Permission Matrix ("Manage Users": Customer Admin ✓,
 * Customer User -).
 */
export function requireTenantRole(...roles: TenantUserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.tenantUser) {
      return next(AppError.unauthorized());
    }
    if (!roles.includes(req.tenantUser.role as TenantUserRole)) {
      return next(AppError.forbidden("FORBIDDEN", `Requires role: ${roles.join(", ")}`));
    }
    next();
  };
}
