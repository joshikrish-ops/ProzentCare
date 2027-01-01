import { NextFunction, Request, Response } from "express";
import { AppDataSource } from "../database/data-source";
import { User } from "../entities/master/User";
import { AppError } from "../utils/AppError";
import { asyncHandler } from "../utils/asyncHandler";
import { verifyAccessToken } from "../utils/jwt";
import { resolvePermissionsForRole } from "../utils/permissionResolver";

/**
 * `auth → tenant → permission` middleware chain (dev standards). This is
 * the `auth` link: verifies the JWT, loads the user, and attaches
 * `req.user` with a resolved permission set so downstream `tenant`
 * middleware (Sprint 3+) and `requirePermission()` checks never re-query
 * the token or the database themselves.
 */
export const authenticate = asyncHandler(async (req: Request, _res: Response, next: NextFunction) => {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    throw AppError.unauthorized("MISSING_TOKEN", "Authorization header is missing or malformed");
  }

  const token = header.slice("Bearer ".length);

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw AppError.unauthorized("INVALID_TOKEN", "Access token is invalid or expired");
  }

  const user = await AppDataSource.getRepository(User).findOne({ where: { id: payload.sub } });
  if (!user) throw AppError.unauthorized("USER_NOT_FOUND", "User no longer exists");
  if (user.status !== "active") throw AppError.forbidden("USER_INACTIVE", "This account is not active");
  if (user.tokenVersion !== payload.tokenVersion) {
    throw AppError.unauthorized("TOKEN_REVOKED", "This session has been revoked, please log in again");
  }

  const permissions = await resolvePermissionsForRole(user.role.id);

  req.user = {
    id: user.id,
    // Sprint 6: every mutation's audit_logs row denormalizes the actor's
    // display name at write time (AuditLog.ts's doc comment) — resolving it
    // here, once, off the user record `authenticate` already loaded, means
    // no downstream controller needs its own extra lookup just to know its
    // own caller's name.
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    roleId: user.role.id,
    roleName: user.role.name,
    permissions,
  };

  next();
});
// Lets config/openapi.ts document which kind of token a route needs.
Object.assign(authenticate, { openapi: { auth: "vendor" as const } });
