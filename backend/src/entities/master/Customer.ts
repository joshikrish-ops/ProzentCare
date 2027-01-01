import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

export type CustomerStatus = "active" | "inactive";

/**
 * A customer's provisioning lifecycle for its tenant store (development
 * plan §1.1/§1.9):
 *  - "pending"     — the master `customers` row was written but tenant
 *                     provisioning (schema/database + migrations) hasn't
 *                     completed yet. Only exists mid-request; a row should
 *                     never be left in this state once the create request
 *                     returns.
 *  - "provisioned" — the tenant store exists and is ready to use. Normal
 *                     steady state for every real customer.
 *  - "failed"      — tenant provisioning threw partway through. The
 *                     master row is deliberately kept (not silently rolled
 *                     back) so the failure is visible in the Customers
 *                     list rather than a customer just disappearing — see
 *                     customers.service.ts. This is the "partially-
 *                     provisioned tenant" failure mode the development
 *                     plan calls out as a designed-for case, not an edge
 *                     case to discover in production (§ Sprint 3/10).
 */
export type CustomerProvisioningStatus = "pending" | "provisioned" | "failed";

/**
 * PRD §36 `customers`, plus two columns the PRD's literal schema doesn't
 * have — `tenantKey` and `provisioningStatus` — because schema-per-tenant
 * (development plan §1.1) is an architecture decision layered on top of the
 * PRD's single-schema starting point. `tenantKey` is the sanitized,
 * immutable identifier `TenantConnectionManager` uses to name that
 * customer's schema (Postgres/MSSQL) or database (MySQL); it's derived
 * from `code` at creation time and never changes afterward, even if `code`
 * could theoretically be edited later, precisely because renaming a live
 * schema/database is out of scope for this API. `code` itself IS the PRD
 * field and is user-editable-at-creation but immutable after (see
 * customers.service.ts) for the same reason.
 */
@Entity("customers")
export class Customer extends UuidEntity {
  @Column()
  name!: string;

  @Index({ unique: true })
  @Column()
  code!: string;

  @Column({ type: "varchar", nullable: true })
  address?: string | null;

  @Column({ type: "varchar", nullable: true })
  country?: string | null;

  @Column({ type: "varchar", nullable: true })
  timezone?: string | null;

  @Column()
  email!: string;

  @Column({ type: "varchar", nullable: true })
  phone?: string | null;

  @Column({ default: "active" })
  status!: CustomerStatus;

  @Index({ unique: true })
  @Column({ name: "tenant_key" })
  tenantKey!: string;

  @Column({ name: "provisioning_status", default: "pending" })
  provisioningStatus!: CustomerProvisioningStatus;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
