import { NextFunction, Request, Response } from "express";
import multer from "multer";
import { AppError } from "../../utils/AppError";
import { env } from "../../config/env";
import { MAX_ATTACHMENT_SIZE_BYTES, MAX_ATTACHMENTS_PER_REQUEST } from "./attachmentPolicy";

/**
 * `multer.memoryStorage()` deliberately — multer's own disk storage engine
 * would couple ticket routes directly to the filesystem, which is exactly
 * what utils/storage.ts's `StorageProvider` interface exists to prevent
 * (PRD §23). Multer here only handles the multipart *parsing*; the actual
 * bytes are handed to `storageProvider.save()` in tickets.service.ts after
 * `assertAllowedAttachment()` has validated them (multer's own `limits`
 * below is a first, cheap size cutoff so an oversized upload doesn't fully
 * buffer into memory before being rejected — the real per-file validation,
 * including the file-type check `limits` can't express, happens in
 * attachmentPolicy.ts).
 */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_ATTACHMENT_SIZE_BYTES, files: MAX_ATTACHMENTS_PER_REQUEST },
}).array("attachments", MAX_ATTACHMENTS_PER_REQUEST);

/**
 * Wraps multer's callback-style error handling so it reaches the app's
 * single `AppError` -> error-middleware pipeline like everything else
 * (dev-standards), instead of multer's own default (an unhandled throw
 * that `errorMiddleware` would still catch, but as an opaque 500 with a
 * multer-internal error code the client can't do anything useful with).
 */
export function uploadAttachments(req: Request, res: Response, next: NextFunction): void {
  upload(req, res, (err: unknown) => {
    if (!err) return next();

    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return next(AppError.badRequest("ATTACHMENT_TOO_LARGE", `Attachments must be ${env.MAX_ATTACHMENT_SIZE_MB}MB or smaller`));
    }
    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_COUNT") {
      return next(AppError.badRequest("TOO_MANY_ATTACHMENTS", `No more than ${MAX_ATTACHMENTS_PER_REQUEST} attachments per request`));
    }
    return next(AppError.badRequest("ATTACHMENT_UPLOAD_FAILED", err instanceof Error ? err.message : "Attachment upload failed"));
  });
}
