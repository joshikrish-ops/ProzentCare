import { Response } from "express";

/** PRD §45 standard success envelope: { success: true, data: {} } */
export function sendSuccess<T>(res: Response, data: T, statusCode = 200) {
  return res.status(statusCode).json({ success: true, data });
}

/** PRD §76's error categories. `code` stays the specific reason; `category` is the broad class. */
export function errorCategory(statusCode: number, code: string): string {
  if (statusCode === 401) return "AUTHENTICATION_ERROR";
  if (statusCode === 403) return "AUTHORIZATION_ERROR";
  if (statusCode === 404) return "NOT_FOUND";
  if (statusCode === 409) return "CONFLICT";
  if (statusCode === 429) return "RATE_LIMITED";
  if (code.startsWith("ATTACHMENT_") || code === "TOO_MANY_ATTACHMENTS") return "FILE_ERROR";
  if (code === "DATABASE_ERROR") return "DATABASE_ERROR";
  if (statusCode >= 500) return "INTERNAL_ERROR";
  return "VALIDATION_ERROR";
}

/** PRD §45 standard error envelope: { success: false, error: { code, message } } */
export function sendError(res: Response, statusCode: number, code: string, message: string, details?: unknown) {
  return res.status(statusCode).json({
    success: false,
    error: { code, category: errorCategory(statusCode, code), message, ...(details !== undefined ? { details } : {}) },
  });
}
