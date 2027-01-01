import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { Application } from "./Application";
import { RESTRICT_ON_DELETE } from "../common/columnTypes";

export type ApplicationModuleStatus = "active" | "inactive";

/**
 * PRD §36 `application_modules` — the "Manage Modules" function under
 * Application Management (§26.4). Deliberately not its own nav item or
 * top-level module; it's always accessed nested under one application
 * (`/applications/:applicationId/modules`), same relationship as Customers
 * -> Customer Users in Sprint 3.
 *
 * `onDelete: RESTRICT_ON_DELETE` blocks deleting an application while it
 * still has modules — the same "don't silently orphan children" rule
 * already applied to Role->User (see columnTypes.ts for the MSSQL-specific
 * `RESTRICT` workaround this resolves to).
 */
@Entity("application_modules")
@Index(["application", "code"], { unique: true })
export class ApplicationModule extends UuidEntity {
  @ManyToOne(() => Application, { onDelete: RESTRICT_ON_DELETE })
  @JoinColumn({ name: "application_id" })
  application!: Application;

  @Column()
  name!: string;

  /** Unique within its application (see the composite index above), not globally. */
  @Column()
  code!: string;

  @Column({ type: "varchar", nullable: true })
  description?: string | null;

  @Column({ default: "active" })
  status!: ApplicationModuleStatus;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
