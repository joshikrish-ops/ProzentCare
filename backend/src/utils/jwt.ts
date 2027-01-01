import jwt from "jsonwebtoken";
import { env } from "../config/env";

export interface AccessTokenPayload {
  sub: string; // user id
  roleId: string;
  tokenVersion: number;
  type: "access";
}

export interface RefreshTokenPayload {
  sub: string;
  tokenVersion: number;
  type: "refresh";
}

/**
 * Sprint 5: a customer's own users (TenantUser, in that customer's tenant
 * store) authenticate too, but they are not master-store `User`s and carry
 * no `roleId`/permission set — instead every payload carries `customerId`
 * (there is no other way to know which tenant store to check `sub` against)
 * and the tenant-scoped `role` string. `type` is deliberately a different
 * literal ("tenant_access"/"tenant_refresh") from the vendor tokens above so
 * a tenant token can never be replayed against a vendor-only endpoint (or
 * vice versa) even though both are signed with the same secret — see
 * middleware/tenantAuth.middleware.ts, which is the only thing that calls
 * the verify functions below.
 */
export interface TenantAccessTokenPayload {
  sub: string; // TenantUser id
  customerId: string;
  role: string;
  tokenVersion: number;
  type: "tenant_access";
}

export interface TenantRefreshTokenPayload {
  sub: string;
  customerId: string;
  tokenVersion: number;
  type: "tenant_refresh";
}

export function signAccessToken(payload: Omit<AccessTokenPayload, "type">): string {
  const options: jwt.SignOptions = { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions["expiresIn"] };
  return jwt.sign({ ...payload, type: "access" }, env.JWT_ACCESS_SECRET, options);
}

export function signRefreshToken(payload: Omit<RefreshTokenPayload, "type">): string {
  const options: jwt.SignOptions = { expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions["expiresIn"] };
  return jwt.sign({ ...payload, type: "refresh" }, env.JWT_REFRESH_SECRET, options);
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
  if (decoded.type !== "access") throw new Error("Not an access token");
  return decoded;
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
  if (decoded.type !== "refresh") throw new Error("Not a refresh token");
  return decoded;
}

export function signTenantAccessToken(payload: Omit<TenantAccessTokenPayload, "type">): string {
  const options: jwt.SignOptions = { expiresIn: env.JWT_ACCESS_EXPIRES_IN as jwt.SignOptions["expiresIn"] };
  return jwt.sign({ ...payload, type: "tenant_access" }, env.JWT_ACCESS_SECRET, options);
}

export function signTenantRefreshToken(payload: Omit<TenantRefreshTokenPayload, "type">): string {
  const options: jwt.SignOptions = { expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions["expiresIn"] };
  return jwt.sign({ ...payload, type: "tenant_refresh" }, env.JWT_REFRESH_SECRET, options);
}

export function verifyTenantAccessToken(token: string): TenantAccessTokenPayload {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as TenantAccessTokenPayload;
  if (decoded.type !== "tenant_access") throw new Error("Not a tenant access token");
  return decoded;
}

export function verifyTenantRefreshToken(token: string): TenantRefreshTokenPayload {
  const decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as TenantRefreshTokenPayload;
  if (decoded.type !== "tenant_refresh") throw new Error("Not a tenant refresh token");
  return decoded;
}
