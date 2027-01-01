import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { SlaInstance } from "./SlaInstance";
import { DATETIME_COLUMN_TYPE } from "../common/columnTypes";

/**
 * Phase 2 PRD — one pause/resume interval for an `SlaInstance` (e.g. a
 * ticket moved to "Pending Customer" pauses its SLA clock; moving back off
 * that status resumes it — Sprint 22 wires the actual status-transition
 * hook). `resumedAt` is nullable because the instance may still be
 * currently paused; `reason` records what caused the pause (typically the
 * status code) for the SLA timeline UI (Sprint 23).
 */
@Entity("sla_pauses")
export class SlaPause extends UuidEntity {
  @ManyToOne(() => SlaInstance, { onDelete: "CASCADE" })
  @JoinColumn({ name: "sla_instance_id" })
  slaInstance!: SlaInstance;

  @Column({ name: "paused_at", type: DATETIME_COLUMN_TYPE })
  pausedAt!: Date;

  @Column({ name: "resumed_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  resumedAt?: Date | null;

  @Column({ type: "varchar", nullable: true })
  reason?: string | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @Column({ name: "dimension", type: "varchar", nullable: true })
  dimension?: string | null;
}
