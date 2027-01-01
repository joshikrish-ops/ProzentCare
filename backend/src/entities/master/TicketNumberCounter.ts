import { Column, CreateDateColumn, Entity, Index, UpdateDateColumn } from "typeorm";
import { UuidEntity } from "../common/UuidEntity";

/**
 * Backs the isolated ticket-numbering service (PRD §15: "unique, sequential,
 * searchable, never reused" and "the numbering mechanism should be isolated
 * so the format can be changed later" — see modules/tickets/ticketNumber.service.ts,
 * the only code that reads/writes this table).
 *
 * Lives in the MASTER store, not any one tenant store, because ticket
 * numbers must be globally unique across every customer's tenant store
 * (development plan §1.9) — a per-tenant counter would let two different
 * customers' tickets collide on the same number. `key` exists (rather than
 * a single hardcoded row) so a future format change (e.g. a per-application
 * or per-year series) can add a second counter row without a schema change;
 * Phase 1 only ever uses the row keyed `"default"`.
 *
 * Incrementing this is done under a row-level lock in a transaction
 * (`SELECT ... FOR UPDATE` via TypeORM's `pessimistic_write`, portable
 * across all three engines) — see ticketNumber.service.ts for why that,
 * not an engine-specific `SEQUENCE`/`AUTO_INCREMENT` trick, is what §1.9
 * requires here.
 */
@Entity("ticket_number_counters")
export class TicketNumberCounter extends UuidEntity {
  @Index({ unique: true })
  @Column()
  key!: string;

  @Column({ name: "last_value", type: "int", default: 0 })
  lastValue!: number;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;
}
