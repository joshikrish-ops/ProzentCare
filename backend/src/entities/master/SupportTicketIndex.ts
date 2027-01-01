import { Column, CreateDateColumn, Entity, Index, PrimaryColumn, UpdateDateColumn } from "typeorm";
import { DATETIME_COLUMN_TYPE } from "../common/columnTypes";
import { SlaState } from "./SlaInstanceIndex";

/**
 * The denormalized cross-tenant ticket index the development plan's §1.1
 * calls for: because the vendor support team needs one unified queue and
 * one set of dashboards across *every* customer (PRD §25/§30), and each
 * customer's actual ticket rows live in that customer's own isolated
 * tenant store, a query spanning all customers would otherwise mean
 * fanning out across every tenant connection. This table exists so that
 * query is one `SELECT` against the master store instead.
 *
 * Written by modules/tickets/supportTicketIndexService.ts as an explicit,
 * best-effort, retried step every time a ticket is created (Sprint 5) or
 * changed (Sprint 6+) in its tenant store — never the source of truth for
 * ticket data itself (the tenant store's own `tickets` row is), and never
 * read from when acting on a specific ticket the caller already has by id
 * (only for cross-customer listing/search/dashboards, which don't exist
 * yet — Sprint 6/7 are what actually query this table; Sprint 5 only
 * writes it, to make sure the write path is reliable before anything
 * depends on reading it).
 *
 * `ticketId` (not a generated id of its own) IS the tenant ticket's own
 * UUID — this row is a 1:1 denormalized projection of that ticket, not an
 * independent entity, so there's no separate identity to invent.
 */
@Entity("support_ticket_index")
export class SupportTicketIndex {
  @PrimaryColumn({ name: "ticket_id", type: "varchar", length: 36 })
  ticketId!: string;

  @Index({ unique: true })
  @Column({ name: "ticket_number" })
  ticketNumber!: string;

  @Column({ name: "customer_id", type: "varchar", length: 36 })
  customerId!: string;

  @Column({ name: "customer_name" })
  customerName!: string;

  @Column({ name: "application_id", type: "varchar", length: 36 })
  applicationId!: string;

  @Column({ name: "application_name" })
  applicationName!: string;

  @Column({ name: "module_id", type: "varchar", length: 36, nullable: true })
  moduleId?: string | null;

  @Column({ name: "module_name", type: "varchar", nullable: true })
  moduleName?: string | null;

  @Column({ name: "ticket_type_id", type: "varchar", length: 36 })
  ticketTypeId!: string;

  @Column({ name: "ticket_type_name" })
  ticketTypeName!: string;

  @Column({ name: "priority_id", type: "varchar", length: 36 })
  priorityId!: string;

  @Column({ name: "priority_code" })
  priorityCode!: string;

  @Column({ name: "severity_id", type: "varchar", length: 36 })
  severityId!: string;

  @Column({ name: "severity_code" })
  severityCode!: string;

  @Column({ name: "status_id", type: "varchar", length: 36 })
  statusId!: string;

  @Column({ name: "status_code" })
  statusCode!: string;

  /** Nullable in Sprint 5 — no ticket is assigned yet (Sprint 6). */
  @Column({ name: "assignee_id", type: "varchar", length: 36, nullable: true })
  assigneeId?: string | null;

  @Column({ name: "assignee_name", type: "varchar", nullable: true })
  assigneeName?: string | null;

  @Column()
  summary!: string;

  /**
   * Round-2 gap-fix (Tier 4 #10) — a capped excerpt of the tenant-store
   * ticket's own `description`, kept here purely so global search can match
   * it (PRD §32) without duplicating the full field across stores; see the
   * `AddSupportTicketIndexDescriptionExcerpt` migration's doc comment for
   * why it's nullable and not backfilled for pre-existing tickets.
   */
  @Column({ name: "description_excerpt", type: "text", nullable: true })
  descriptionExcerpt?: string | null;

  /**
   * Sprint 23 (SLA UI) — denormalized from `SlaInstanceIndex` by
   * `slaInstanceIndexService.upsert()`/`.patch()` after their own save, so
   * the Ticket Queue can show an SLA column/filter without a per-row
   * tenant-store lookup. `null` on every column means "no SLA policy
   * attached / not yet evaluated" rather than a false at-risk/met state.
   * `type: "varchar"` explicit for the same cross-file-string-literal-union
   * reason `SlaInstanceIndex.ts`'s own state columns need it.
   */
  /** PRD §29's Category filter. */
  @Column({ name: "category_id", type: "varchar", length: 36, nullable: true })
  categoryId?: string | null;

  @Column({ name: "sla_response_state", type: "varchar", nullable: true })
  slaResponseState?: SlaState | null;

  @Column({ name: "sla_resolution_state", type: "varchar", nullable: true })
  slaResolutionState?: SlaState | null;

  @Column({ name: "sla_response_due_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  slaResponseDueAt?: Date | null;

  @Column({ name: "sla_resolution_due_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  slaResolutionDueAt?: Date | null;

  /**
   * Sprint 26 (Dashboards) — denormalized from `Ticket.escalationLevel`
   * (Sprint 19) by `tickets.service.ts`'s `escalateTicket()`, the same
   * "sync a cross-customer projection right after the tenant-store mutation
   * that changed it" shape every other column on this table already
   * follows. See the `AddEscalationFieldsToSupportTicketIndex` migration's
   * doc comment for why this is two flat fields rather than a third
   * master-store index table logging every individual escalation event.
   */
  @Column({ name: "escalation_level", default: 0 })
  escalationLevel!: number;

  @Column({ name: "last_escalated_at", type: DATETIME_COLUMN_TYPE, nullable: true })
  lastEscalatedAt?: Date | null;

  @CreateDateColumn({ name: "created_at" })
  createdAt!: Date;

  @UpdateDateColumn({ name: "updated_at" })
  updatedAt!: Date;

  @Column({ name: "support_level_id", type: "varchar", nullable: true })
  supportLevelId?: string | null;

  @Column({ name: "sla_policy_id", type: "varchar", nullable: true })
  slaPolicyId?: string | null;
}
