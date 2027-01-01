import request from "supertest";
import { Express } from "express";
import { createApp } from "../../src/app";
import { AppDataSource } from "../../src/database/data-source";
import { tenantConnectionManager } from "../../src/database/tenant-connection-manager";
import { env } from "../../src/config/env";

/**
 * Shared plumbing for the Sprint 10 integration suite. Every test file
 * imports `getApp()`/`initDb()`/`closeDb()` rather than repeating this
 * boilerplate — the suite runs the real Express app in-process against
 * supertest (exactly like the pre-existing test/health.test.ts), backed by
 * a REAL initialized `AppDataSource`, since every route handler in this
 * codebase reaches the database through that global, not through anything
 * a test could inject.
 */
let app: Express | undefined;

export function getApp(): Express {
  if (!app) app = createApp();
  return app;
}

export async function initDb(): Promise<void> {
  if (!AppDataSource.isInitialized) {
    await AppDataSource.initialize();
  }
}

export async function closeDb(): Promise<void> {
  await tenantConnectionManager.closeAll();
  if (AppDataSource.isInitialized) {
    await AppDataSource.destroy();
  }
}

export interface AuthedVendor {
  accessToken: string;
  userId: string;
  email: string;
}

export async function loginVendor(email: string, password: string): Promise<AuthedVendor> {
  const res = await request(getApp()).post(`${env.API_BASE_PATH}/auth/login`).send({ email, password });
  if (res.status !== 200) {
    throw new Error(`loginVendor(${email}) failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { accessToken: res.body.data.accessToken, userId: res.body.data.user.id, email };
}

export async function loginSuperAdmin(): Promise<AuthedVendor> {
  return loginVendor(env.SEED_SUPER_ADMIN_EMAIL, env.SEED_SUPER_ADMIN_PASSWORD);
}

export interface AuthedTenantUser {
  accessToken: string;
  userId: string;
}

export async function loginCustomer(customerCode: string, email: string, password: string): Promise<AuthedTenantUser> {
  const res = await request(getApp())
    .post(`${env.API_BASE_PATH}/auth/customer-login`)
    .send({ customerCode, email, password });
  if (res.status !== 200) {
    throw new Error(`loginCustomer(${customerCode}, ${email}) failed: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return { accessToken: res.body.data.accessToken, userId: res.body.data.user.id };
}

export function authed(token: string) {
  return { Authorization: `Bearer ${token}` };
}

export const API = env.API_BASE_PATH;

/** A short, run-unique suffix so repeated local runs (not an issue in CI's always-fresh service containers) don't collide on unique codes/emails. */
export function unique(prefix: string): string {
  return `${prefix}${Date.now().toString(36).slice(-6)}${Math.floor(Math.random() * 36 ** 2)
    .toString(36)
    .padStart(2, "0")}`;
}
