import { AsyncLocalStorage } from "node:async_hooks";
import type { Request } from "express";

/** PRD §76 — lets every log line written while serving a request carry its correlation id and user id. */
export const requestContext = new AsyncLocalStorage<{ requestId: string; req: Request }>();

export function currentRequestFields(): { requestId?: string; userId?: string } {
  const store = requestContext.getStore();
  if (!store) return {};
  const userId = store.req.user?.id ?? store.req.tenantUser?.id;
  return { requestId: store.requestId, ...(userId ? { userId } : {}) };
}
