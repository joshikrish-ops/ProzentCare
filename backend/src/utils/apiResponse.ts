import { Response } from "express";

/** PRD §45 standard success envelope: { success: true, data: {} } */
export function sendSuccess<T>(res: Response, data: T, statusCode = 200) {
  return res.status(statusCode).json({ success: true, data });
}

/** PRD §45 standard error envelope: { success: false, error: { code, message } } */
export function sendError(res: Response, statusCode: number, code: string, message: string, details?: unknown) {
  return res.status(statusCode).json({
    success: false,
    error: { code, message, ...(details !== undefined ? { details } : {}) },
  });
}
