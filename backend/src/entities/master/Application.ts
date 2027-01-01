import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

export type ApplicationStatus = "active" | "inactive";

/**
 * PRD §36 `applications` (Application Management, §26.4). One of the
 * dimensions tickets are filed against from Sprint 5 onward — `code` is
 * the stable, unique reference other tables (eventually `tickets`) point
 * at, so it's indexed unique but otherwise treated like any other editable
 * field (no immutable-after-create rule like Customer.tenantKey needs,
 * since nothing derives a physical resource name from it).
 */
@Entity("applications")
export class Application extends UuidEntity {
  @Column()
  name!: string;

  @Index({ unique: true })
  @Column()
  code!: string;

  @Column({ type: "varchar", nullable: true })
  description?: string | null;

  @Column({ type: "varchar", nullable: true })
  version?: string | null;

  /** A URL/path to the logo asset — Phase 1 has no file-upload for this yet, so it's a plain string field. */
  @Column({ type: "varchar", nullable: true })
  logo?: string | null;

  /** PRD gap-fix (§10): the internal team/person accountable for this application — a free-text field, same treatment as `description`/`version`. */
  @Column({ type: "varchar", nullable: true })
  owner?: string | null;

  @Column({ default: "active" })
  status!: ApplicationStatus;

  /** Round-2 gap-fix (Tier 3 #6) — the vendor `User.id` that created this application, populated going forward only (see the `AddApplicationCreatedBy` migration's doc comment). Not a hard FK; `varchar(36)`, same portability treatment as every other id-shaped column (see `UuidEntity.ts`). */
  @Column({ name: "created_by", type: "varchar", length: 36, nullable: true })
  createdBy?: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
