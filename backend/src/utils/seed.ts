import { Repository } from "typeorm";
import { SeedTombstone } from "../entities/master/SeedTombstone";

/**
 * Runs `create()` only if this seed row was never deliberately deleted
 * (no tombstone) and doesn't already exist. Idempotent and safe to call on
 * every boot/deploy. See entities/master/SeedTombstone.ts.
 */
export async function seedIfNotTombstoned(opts: {
  tombstoneRepo: Repository<SeedTombstone>;
  entityType: string;
  entityKey: string;
  exists: () => Promise<boolean>;
  create: () => Promise<unknown>;
}): Promise<"created" | "skipped-exists" | "skipped-tombstoned"> {
  const tombstoned = await opts.tombstoneRepo.findOneBy({
    entityType: opts.entityType,
    entityKey: opts.entityKey,
  });
  if (tombstoned) return "skipped-tombstoned";

  if (await opts.exists()) return "skipped-exists";

  await opts.create();
  return "created";
}

/**
 * Records a tombstone for a seeded row an admin deliberately deleted.
 * Call this from the delete endpoint for any entity that has a seed
 * function, in the same transaction as the delete itself.
 */
export async function tombstoneSeed(
  tombstoneRepo: Repository<SeedTombstone>,
  entityType: string,
  entityKey: string,
  deletedBy?: string,
): Promise<void> {
  const existing = await tombstoneRepo.findOneBy({ entityType, entityKey });
  if (existing) return;
  await tombstoneRepo.save(tombstoneRepo.create({ entityType, entityKey, deletedBy: deletedBy ?? null }));
}
