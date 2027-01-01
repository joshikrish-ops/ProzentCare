import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { Application } from "./Application";

export type CategoryStatus = "active" | "inactive";

/**
 * PRD §13/§36 `categories`. "Categories may optionally be associated with
 * an application" — nullable relation, `onDelete: "SET NULL"` so deleting
 * an application un-scopes its categories rather than deleting them.
 * `SET NULL` (unlike `RESTRICT`) is standard T-SQL too, so it needs none of
 * the MSSQL workaround in columnTypes.ts.
 *
 * Deliberately no DB-level unique constraint on `name` (scoped or global):
 * a nullable FK in a composite unique index behaves differently across
 * engines — Postgres/MySQL treat every NULL as distinct (any number of
 * app-less categories named the same thing would be allowed), MSSQL allows
 * only one NULL total in a unique index (the second app-less category,
 * named anything, would fail to insert). categories.service.ts enforces
 * "unique name within its application (or among the unscoped ones)" in
 * application code instead, so behavior is identical on all three engines.
 */
@Entity("categories")
export class Category extends UuidEntity {
  @ManyToOne(() => Application, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "application_id" })
  application?: Application | null;

  @Column()
  name!: string;

  @Column({ type: "varchar", nullable: true })
  description?: string | null;

  @Column({ default: "active" })
  status!: CategoryStatus;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
