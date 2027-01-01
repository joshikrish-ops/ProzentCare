import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, Unique } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { SlaPolicy } from "./SlaPolicy";
import { BusinessCalendar } from "./BusinessCalendar";
import { DATETIME_COLUMN_TYPE } from "../common/columnTypes";

export type SlaCalculationMode = "business_hours" | "24x7";

/**
 * Phase 2 PRD — one immutable, timestamped snapshot of an `SlaPolicy`'s
 * calculation configuration (development plan §1.1/§3). A policy can have
 * many versions over time; `isCurrent` marks the one new `SlaInstance`s are
 * created against (Sprint 21's initialization hook reads it), while older
 * versions are kept forever, unedited, because an already-running
 * `SlaInstance` snapshots the version id it was created under — editing a
 * past version out from under it would silently change a ticket's already-
 * agreed SLA target after the fact, exactly what "never auto-recalculate"
 * (development plan §3) rules out.
 *
 * `businessCalendar` is nullable: `calculationMode: "24x7"` needs no
 * calendar at all, and a policy resolver may leave it unset to mean "the
 * platform-wide default calendar" (see `BusinessCalendar.isDefault`).
 *
 * The actual response/resolution time targets live one level down, in
 * `SlaPolicyRule`, one row per `Priority` — see that entity's doc comment
 * for why.
 */
@Entity("sla_policy_versions")
@Unique(["slaPolicy", "versionNumber"])
export class SlaPolicyVersion extends UuidEntity {
  @ManyToOne(() => SlaPolicy, { onDelete: "CASCADE" })
  @JoinColumn({ name: "sla_policy_id" })
  slaPolicy!: SlaPolicy;

  @Column({ name: "version_number", type: "int" })
  versionNumber!: number;

  @ManyToOne(() => BusinessCalendar, { nullable: true, onDelete: "SET NULL" })
  @JoinColumn({ name: "business_calendar_id" })
  businessCalendar?: BusinessCalendar | null;

  @Column({ name: "calculation_mode", default: "24x7" })
  calculationMode!: SlaCalculationMode;

  /** Only ever set false when a newer version supersedes it (sla-policies.service.ts flips the previous current version off in the same transaction it creates the new one). */
  @Column({ name: "is_current", default: true })
  isCurrent!: boolean;

  @Column({ name: "effective_from", type: DATETIME_COLUMN_TYPE })
  effectiveFrom!: Date;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
