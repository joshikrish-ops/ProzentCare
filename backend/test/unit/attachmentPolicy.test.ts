import { assertAllowedAttachment, MAX_ATTACHMENT_SIZE_BYTES } from "../../src/modules/tickets/attachmentPolicy";
import { AppError } from "../../src/utils/AppError";

/**
 * Sprint 10 "file upload testing" — the pure, synchronous half of
 * attachment validation (the multipart-parsing half is covered by
 * upload.middleware's use of multer's own `limits`, exercised indirectly
 * in the integration suite's real-request attachment tests).
 */
describe("assertAllowedAttachment", () => {
  it.each(["pdf", "doc", "docx", "xls", "xlsx", "csv", "txt", "png", "jpg", "jpeg", "zip", "log"])(
    "allows a .%s file within the size limit",
    (ext) => {
      expect(() => assertAllowedAttachment(`evidence.${ext}`, 1024)).not.toThrow();
    },
  );

  it("is case-insensitive on the extension", () => {
    expect(() => assertAllowedAttachment("Screenshot.PNG", 1024)).not.toThrow();
  });

  it("rejects a disallowed extension, e.g. an executable", () => {
    expect(() => assertAllowedAttachment("payload.exe", 1024)).toThrow(AppError);
    try {
      assertAllowedAttachment("payload.exe", 1024);
      throw new Error("expected assertAllowedAttachment to throw");
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).code).toBe("ATTACHMENT_TYPE_NOT_ALLOWED");
      expect((err as AppError).statusCode).toBe(400);
    }
  });

  it("rejects a double extension used to disguise a disallowed type (e.g. a script named to look like a log)", () => {
    // path.extname only ever returns the LAST extension, so
    // "reverse-shell.sh.exe" and "notes.txt.exe" are both correctly
    // rejected on ".exe" — worth a named regression test since this is
    // exactly the kind of upload-bypass attempt Sprint 10's security pass
    // is meant to catch.
    expect(() => assertAllowedAttachment("notes.txt.exe", 1024)).toThrow(AppError);
  });

  it("rejects a file with no extension at all", () => {
    expect(() => assertAllowedAttachment("README", 1024)).toThrow(AppError);
  });

  it("rejects an oversized file even with an allowed extension", () => {
    try {
      assertAllowedAttachment("big.pdf", MAX_ATTACHMENT_SIZE_BYTES + 1);
      throw new Error("expected assertAllowedAttachment to throw");
    } catch (err) {
      expect(err).toBeInstanceOf(AppError);
      expect((err as AppError).code).toBe("ATTACHMENT_TOO_LARGE");
    }
  });

  it("accepts a file exactly at the size limit", () => {
    expect(() => assertAllowedAttachment("exact.pdf", MAX_ATTACHMENT_SIZE_BYTES)).not.toThrow();
  });

  it("is not fooled by a path-traversal filename — extension is still what's checked", () => {
    // Path traversal in the *stored* filename is a storage-layer concern
    // (utils/storage.ts generates its own key rather than trusting
    // originalname — see that file), not this function's job; this test
    // documents that assertAllowedAttachment only ever looks at the
    // extension, so "../../etc/passwd.png" is allowed through by this
    // check specifically (and must be neutralized downstream).
    expect(() => assertAllowedAttachment("../../etc/passwd.png", 1024)).not.toThrow();
    expect(() => assertAllowedAttachment("../../etc/passwd", 1024)).toThrow(AppError);
  });
});
