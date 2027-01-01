import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, Unique } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { SlaPolicyVersion } from "./SlaPolicyVersion";
import { Priority } from "./Priority";
import { RESTRICT_ON_DELETE } from "../common/columnTypes";

/**
 * Phase 2 PRD — the actual response/resolution time targets, one row per
 * `Priority` within one `SlaPolicyVersion` (e.g. P1 -> 30min response /
 * 4hr resolution, P2 -> 1hr / 8hr, ... within the same policy). This is
 * what the development plan's §1.1 called the "SlaPolicyPriority/rules
 * sub-table" — kept as its own child of `SlaPolicyVersion` (not a column
 * on the version itself) so one policy can express a full priority-graded
 * response matrix instead of a single flat target.
 *
 * `priority` is `RESTRICT_ON_DELETE`, not `SET NULL`: a rule with no
 * priority scope is meaningless (there would be nothing left to key it by),
 * so a `Priority` still referenced by a rule can't be deleted out from
 * under it — an admin must remove/repoint the rule first, same reasoning
 * as `SupportGroup.supportLevel`.
 */
@Entity("sla_policy_rules")
@Unique(["slaPolicyVersion", "priority"])
export class SlaPolicyRule extends UuidEntity {
  @ManyToOne(() => SlaPolicyVersion, { onDelete: "CASCADE" })
  @JoinColumn({ name: "sla_policy_version_id" })
  slaPolicyVersion!: SlaPolicyVersion;

  @ManyToOne(() => Priority, { onDelete: RESTRICT_ON_DELETE })
  @JoinColumn({ name: "priority_id" })
  priority!: Priority;

  @Column({ name: "response_time_minutes", type: "int" })
  responseTimeMinutes!: number;

  @Column({ name: "resolution_time_minutes", type: "int" })
  resolutionTimeMinutes!: number;

  /** % of the target elapsed at which a warning event fires (Sprint 22's worker) — e.g. 80 means "warn once 80% of the response/resolution window has elapsed." Nullable: a rule can opt out of warnings entirely. */
  @Column({ name: "warning_threshold_percent", type: "int", nullable: true })
  warningThresholdPercent?: number | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @Column({ name: "critical_threshold_percent", type: "int", nullable: true })
  criticalThresholdPercent?: number | null;

  @Column({ name: "warning_remaining_minutes", type: "int", nullable: true })
  warningRemainingMinutes?: number | null;
}
