import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, Unique } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";
import { SlaInstance } from "./SlaInstance";
import { DATETIME_COLUMN_TYPE } from "../common/columnTypes";

export type SlaEventType =
  | "RESPONSE_WARNING"
  | "RESPONSE_BREACH"
  | "RESOLUTION_WARNING"
  | "RESOLUTION_BREACH"
  | "PAUSED"
  | "RESUMED"
  | "COMPLETED"
  | "CANCELLED";

/**
 * Phase 2 PRD — an immutable log of every state transition an
 * `SlaInstance` goes through, and the idempotency guard the SLA worker
 * (Sprint 22) uses to make sure it never fires the same notification/
 * escalation twice for the same instance.
 *
 * `threshold` (development plan §1.4) is deliberately `NOT NULL` with a
 * sentinel default of `0`, NOT a nullable column, specifically so
 * `@Unique(["slaInstance", "eventType", "threshold"])` below is a real,
 * portable composite unique index on all three engines. A nullable
 * `threshold` would hit the exact MSSQL pitfall `columnTypes.ts` and
 * `Category`'s own uniqueness check already document: Postgres/MySQL treat
 * every NULL in a unique index as distinct (fine), but MSSQL allows only
 * one NULL total across the whole table (not fine — the second
 * non-threshold event of any type would fail to insert). Every event that
 * isn't threshold-specific (`PAUSED`/`RESUMED`/`COMPLETED`/`CANCELLED`,
 * and `*_BREACH`, which only ever happens once per instance) uses `0`;
 * `*_WARNING` events use the actual warning percentage crossed (from
 * `SlaPolicyRule.warningThresholdPercent`), so a future policy that defines
 * more than one warning threshold (e.g. 50% and 80%) can fire each exactly
 * once without the two colliding.
 */
@Entity("sla_events")
@Unique(["slaInstance", "eventType", "threshold"])
export class SlaEvent extends UuidEntity {
  @ManyToOne(() => SlaInstance, { onDelete: "CASCADE" })
  @JoinColumn({ name: "sla_instance_id" })
  slaInstance!: SlaInstance;

  // Explicit `type: "varchar"` defensively — `SlaEventType` is declared in
  // this same file so per-file transpilation resolves it correctly today,
  // but see `TicketEscalation.ts`'s `triggerType` doc comment for why that
  // same-file coincidence is not something to rely on for a string-union
  // column.
  @Column({ name: "event_type", type: "varchar" })
  eventType!: SlaEventType;

  /** Sentinel `0` for non-threshold events — see doc comment above. */
  @Column({ type: "int", default: 0 })
  threshold!: number;

  @Column({ name: "occurred_at", type: DATETIME_COLUMN_TYPE })
  occurredAt!: Date;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;
}
