import { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { QueryFailedError } from "typeorm";
import { AppError } from "../utils/AppError";
import { sendError } from "../utils/apiResponse";
import { logger } from "../config/logger";

/**
 * The one place errors are turned into the PRD §45 response envelope.
 * Every module throws `AppError`; anything else reaching here is a bug and
 * is logged with a stack trace but never leaks internal detail to the
 * client.
 */
export function errorMiddleware(err: unknown, req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(err.message, { code: err.code, path: req.path, stack: err.stack });
    }
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    return sendError(res, 400, "VALIDATION_ERROR", "Request validation failed", err.flatten());
  }

  if (err instanceof QueryFailedError) {
    logger.error("Database error", { path: req.path, message: err.message, stack: err.stack });
    return sendError(res, 500, "DATABASE_ERROR", "A database error occurred");
  }

  logger.error("Unhandled error", {
    path: req.path,
    message: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });
  return sendError(res, 500, "INTERNAL_ERROR", "An unexpected error occurred");
}

export function notFoundMiddleware(req: Request, res: Response) {
  return sendError(res, 404, "ROUTE_NOT_FOUND", `No route for ${req.method} ${req.originalUrl}`);
}
