import { NextFunction, Request, Response } from "express";
import { AppError } from "../utils/AppError";
import { PermissionCode } from "../constants/permissions";

/**
 * The `permission` link in the `auth → tenant → permission` chain.
 * Granular per-action, never a combined `isAdmin` flag (dev-standards
 * "Read this first" #1) — every mutating route names the exact permission
 * string it requires, e.g. `requirePermission("USER_CREATE")`.
 *
 * Pass multiple codes to require ALL of them; use `requireAnyPermission`
 * below for an OR check.
 */
export function requirePermission(...codes: PermissionCode[]) {
  const middleware = (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }
    const missing = codes.filter((code) => !req.user!.permissions.has(code));
    if (missing.length > 0) {
      return next(AppError.forbidden("FORBIDDEN", `Missing required permission(s): ${missing.join(", ")}`));
    }
    next();
  };
  return Object.assign(middleware, { openapi: { permissions: { codes, mode: "all" as const } } });
}

export function requireAnyPermission(...codes: PermissionCode[]) {
  const middleware = (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(AppError.unauthorized());
    }
    const hasOne = codes.some((code) => req.user!.permissions.has(code));
    if (!hasOne) {
      return next(AppError.forbidden("FORBIDDEN", `Requires one of: ${codes.join(", ")}`));
    }
    next();
  };
  return Object.assign(middleware, { openapi: { permissions: { codes, mode: "any" as const } } });
}
