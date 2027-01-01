import { DataSource } from "typeorm";
import { logger } from "../../config/logger";
import { Customer } from "../../entities/master/Customer";
import { WorkflowTransition } from "../../entities/master/WorkflowTransition";
import { Ticket } from "../../entities/tenant/Ticket";
import type { Definition } from "./definition";

export interface GateContext {
  ds: DataSource;
  customer: Customer;
  ticket: Ticket;
  definition: Definition;
  transition?: WorkflowTransition;
  /** The status the ticket is leaving; `ticket.statusId` may already hold the target. */
  fromStatusId: string;
  targetStatusId: string;
  override: boolean;
}

/** Extra conditions a transition must pass (approvals register one in Phase 3B). Returns why it is blocked. */
export type TransitionGate = (context: GateContext) => Promise<string | null>;

const gates: TransitionGate[] = [];
export function registerTransitionGate(gate: TransitionGate): void {
  gates.push(gate);
}

export async function transitionGateReason(context: GateContext): Promise<string | null> {
  for (const gate of gates) {
    const reason = await gate(context);
    if (reason) return reason;
  }
  return null;
}

/** Work that follows a ticket change (routing, approvals, later rules). Registered here so the ticket service imports none of them. */
export type TicketEvent = "TICKET_CREATED" | "TICKET_UPDATED" | "STATUS_CHANGED";
export type TicketHook = (ds: DataSource, customer: Customer, ticketId: string, event: TicketEvent, change: { fromStatusId?: string; toStatusId?: string }) => Promise<void>;

const hooks: TicketHook[] = [];
export function registerTicketHook(hook: TicketHook): void {
  hooks.push(hook);
}

/** Best-effort: a failing follow-up never fails the ticket change that caused it. */
export async function runTicketHooks(ds: DataSource, customer: Customer, ticketId: string, event: TicketEvent, change: { fromStatusId?: string; toStatusId?: string } = {}): Promise<void> {
  for (const hook of hooks) {
    try {
      await hook(ds, customer, ticketId, event, change);
    } catch (err) {
      logger.error("Ticket follow-up failed", { ticketId, event, error: err instanceof Error ? err.message : err });
    }
  }
}
