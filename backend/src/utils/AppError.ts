/**
 * The single error class every module throws (dev-standards §"API routes":
 * "auth → tenant → permission middleware chain, single AppError"). Anything
 * that isn't an AppError is treated by the error middleware as an
 * unexpected 500 — see middleware/error.middleware.ts.
 */
export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "AppError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Error.captureStackTrace(this, this.constructor);
  }

  static badRequest(code: string, message: string, details?: unknown) {
    return new AppError(400, code, message, details);
  }
  static unauthorized(code = "UNAUTHORIZED", message = "Authentication required") {
    return new AppError(401, code, message);
  }
  static forbidden(code = "FORBIDDEN", message = "You do not have permission to perform this action") {
    return new AppError(403, code, message);
  }
  static notFound(code: string, message: string) {
    return new AppError(404, code, message);
  }
  static conflict(code: string, message: string, details?: unknown) {
    return new AppError(409, code, message, details);
  }
  static internal(message = "Internal server error") {
    return new AppError(500, "INTERNAL_ERROR", message);
  }
}
