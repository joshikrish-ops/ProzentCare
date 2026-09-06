import { Column, CreateDateColumn, Entity, Unique } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

/**
 * dev-standards lessons-learned #: seeded reference data (roles,
 * permissions today; ticket types/categories/priorities/severities/
 * statuses from Sprint 4 onward) must not be silently recreated by a
 * re-run of the seed script after an admin deliberately deletes one.
 *
 * Whenever a delete endpoint removes a row that originated from a seed
 * function, it must insert a matching tombstone here in the same
 * transaction — see utils/seed.ts `seedIfNotTombstoned`.
 */
@Entity("seed_tombstones")
@Unique(["entityType", "entityKey"])
export class SeedTombstone extends UuidEntity {
  /** e.g. "role", "permission", later "ticket_type", "priority", ... */
  @Column({ name: "entity_type" })
  entityType!: string;

  /** The seed's natural key within that type, e.g. a role name. */
  @Column({ name: "entity_key" })
  entityKey!: string;

  @Column({ name: "deleted_by", type: "varchar", length: 36, nullable: true })
  deletedBy?: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
