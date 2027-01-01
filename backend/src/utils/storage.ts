import { promises as fs } from "node:fs";
import path from "node:path";
import { env } from "../config/env";

/**
 * PRD §23: "File storage must be abstracted from business logic." Every
 * caller (modules/tickets/*) talks to this interface, never to `fs`
 * directly — swapping in S3/Azure/GCS later (PRD's own "Future storage"
 * list) means writing one new class here, not touching a single ticket
 * module file. `key` is an opaque, storage-provider-chosen string; callers
 * never construct a filesystem path themselves (see
 * `LocalDiskStorageProvider.sanitize` below for why).
 */
export interface StorageProvider {
  save(key: string, data: Buffer): Promise<void>;
  read(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
  /** `null` when nothing is stored under the key. */
  getMetadata(key: string): Promise<{ sizeBytes: number; modifiedAt: Date } | null>;
}

/**
 * Phase 1's only implementation (development plan §0: "Local disk in Phase
 * 1, behind a storage interface"). Files live under `env.UPLOAD_DIR`,
 * namespaced by whatever key the caller builds (tickets.service.ts uses
 * `tenants/<tenantKey>/tickets/<ticketId>/<attachmentId>-<sanitizedName>`)
 * — this class doesn't know or care about that structure, it just treats
 * the key as a relative path and creates parent directories as needed.
 */
class LocalDiskStorageProvider implements StorageProvider {
  private readonly root = path.resolve(env.UPLOAD_DIR);

  /**
   * Collapses `..`/leading slashes out of a key before it ever reaches the
   * filesystem — a defense-in-depth check, since every key passed in today
   * is already built from a generated UUID plus a sanitized filename
   * (modules/tickets/tickets.service.ts), never from unescaped user input
   * directly.
   */
  private resolve(key: string): string {
    const normalized = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, "");
    const full = path.join(this.root, normalized);
    if (!full.startsWith(this.root)) {
      throw new Error(`Storage key escapes the upload root: ${key}`);
    }
    return full;
  }

  async save(key: string, data: Buffer): Promise<void> {
    const full = this.resolve(key);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, data);
  }

  async read(key: string): Promise<Buffer> {
    return fs.readFile(this.resolve(key));
  }

  async delete(key: string): Promise<void> {
    await fs.rm(this.resolve(key), { force: true });
  }

  async exists(key: string): Promise<boolean> {
    return (await this.getMetadata(key)) !== null;
  }

  async getMetadata(key: string): Promise<{ sizeBytes: number; modifiedAt: Date } | null> {
    try {
      const stats = await fs.stat(this.resolve(key));
      return { sizeBytes: stats.size, modifiedAt: stats.mtime };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }
}

export const storageProvider: StorageProvider = new LocalDiskStorageProvider();

/**
 * Strips anything that isn't a safe filename character, so a user-supplied
 * original filename (which DOES reach this function, unlike the storage
 * key itself) can be embedded in a storage key without ever being
 * interpreted as a path segment (`../`, absolute paths, null bytes, etc).
 */
export function sanitizeFileName(name: string): string {
  const base = path.basename(name).replace(/[^a-zA-Z0-9._-]/g, "_");
  return base.length > 0 ? base.slice(-150) : "file";
}
