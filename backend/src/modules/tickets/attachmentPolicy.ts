import path from "node:path";
import { env } from "../../config/env";
import { AppError } from "../../utils/AppError";

/** PRD §23's exact supported-file-type list. */
const ALLOWED_EXTENSIONS = new Set(["pdf", "doc", "docx", "xls", "xlsx", "csv", "txt", "png", "jpg", "jpeg", "zip", "log"]);

export const MAX_ATTACHMENT_SIZE_BYTES = env.MAX_ATTACHMENT_SIZE_MB * 1024 * 1024;
export const MAX_ATTACHMENTS_PER_REQUEST = 10;

/**
 * PRD §23: "File size validation, file type validation." Extension-based
 * (not the browser-supplied `mimetype`, which is client-controlled and
 * trivially spoofable) — good enough for Phase 1's stated requirement; a
 * real content-sniffing check is a hardening item for Sprint 10's security
 * testing pass, not Sprint 5 scope.
 */
export function assertAllowedAttachment(originalName: string, sizeBytes: number): void {
  const ext = path.extname(originalName).replace(/^\./, "").toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw AppError.badRequest(
      "ATTACHMENT_TYPE_NOT_ALLOWED",
      `"${originalName}" is not an allowed file type. Allowed types: ${[...ALLOWED_EXTENSIONS].join(", ")}`,
    );
  }
  if (sizeBytes > MAX_ATTACHMENT_SIZE_BYTES) {
    throw AppError.badRequest(
      "ATTACHMENT_TOO_LARGE",
      `"${originalName}" exceeds the ${env.MAX_ATTACHMENT_SIZE_MB}MB attachment size limit`,
    );
  }
}

/** The MIME type the server assigns; the browser-supplied one is never trusted or stored. */
const MIME_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv",
  txt: "text/plain",
  log: "text/plain",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  zip: "application/zip",
};

const startsWith = (data: Buffer, ...bytes: number[]) => bytes.every((b, i) => data[i] === b);
const isZip = (d: Buffer) => startsWith(d, 0x50, 0x4b);
const isOle = (d: Buffer) => startsWith(d, 0xd0, 0xcf, 0x11, 0xe0);
const isExecutable = (d: Buffer) => startsWith(d, 0x4d, 0x5a, 0x90, 0x00) || startsWith(d, 0x7f, 0x45, 0x4c, 0x46);
/** UTF-16 text (common for Windows logs) is full of zero bytes but starts with a byte-order mark. */
const isText = (d: Buffer) => startsWith(d, 0xff, 0xfe) || startsWith(d, 0xfe, 0xff) || !d.subarray(0, 8192).includes(0);

const CONTENT_CHECKS: Record<string, (data: Buffer) => boolean> = {
  pdf: (d) => d.subarray(0, 1024).includes("%PDF"),
  png: (d) => startsWith(d, 0x89, 0x50, 0x4e, 0x47),
  jpg: (d) => startsWith(d, 0xff, 0xd8, 0xff),
  jpeg: (d) => startsWith(d, 0xff, 0xd8, 0xff),
  zip: isZip,
  docx: (d) => isZip(d) || isOle(d), // OLE = password-protected Office file
  xlsx: (d) => isZip(d) || isOle(d),
  doc: (d) => isOle(d) || isZip(d) || d.subarray(0, 5).toString() === "{\\rtf",
  xls: (d) => isOle(d) || isZip(d) || isText(d), // many systems export HTML/XML/TSV as .xls
  csv: isText,
  txt: isText,
  log: isText,
};

/** PRD §72 "Validate MIME type": the bytes must match the extension. Returns the MIME type to store. */
export function assertContentMatchesType(originalName: string, data: Buffer): string {
  const ext = path.extname(originalName).replace(/^\./, "").toLowerCase();
  if (isExecutable(data) || !CONTENT_CHECKS[ext]?.(data)) {
    throw AppError.badRequest("ATTACHMENT_CONTENT_MISMATCH", `The content of "${originalName}" does not match its file type`);
  }
  return MIME_TYPES[ext];
}
