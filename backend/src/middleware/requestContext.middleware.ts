import { NextFunction, Request, Response } from "express";
import { v4 as uuidv4 } from "uuid";
import { currentRequestFields, requestContext } from "../config/requestContext";
import { logger } from "../config/logger";

/** An id supplied by a proxy or caller is reused only if it is short and plain, so it cannot forge log content. */
const SAFE_ID = /^[A-Za-z0-9._-]{8,64}$/;

export function requestContextMiddleware(req: Request, res: Response, next: NextFunction) {
  const supplied = req.get("x-request-id");
  const requestId = supplied && SAFE_ID.test(supplied) ? supplied : uuidv4();
  const startedAt = Date.now();
  res.setHeader("X-Request-Id", requestId);

  requestContext.run({ requestId, req }, () => {
    // `req.originalUrl` without its query string: query strings can carry tokens.
    const path = req.originalUrl.split("?")[0];
    const fields = () => ({ ...currentRequestFields(), requestId });
    res.on("finish", () => {
      const userId = req.user?.id ?? req.tenantUser?.id;
      logger.info("Request completed", {
        ...fields(),
        ...(userId ? { userId } : {}),
        module: path.replace(/^\/api\/v\d+\//, "").split("/")[0],
        operation: `${req.method} ${path}`,
        outcome: res.statusCode < 400 ? "success" : "failure",
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
      });
    });
    next();
  });
}
