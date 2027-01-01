import { DataSource } from "typeorm";
import { Customer } from "../../entities/master/Customer";
import { EscalationTriggerType } from "../../entities/master/EscalationRule";
import { Ticket } from "../../entities/tenant/Ticket";
import { SlaEvent, SlaEventType } from "../../entities/tenant/SlaEvent";
import { SlaInstance } from "../../entities/tenant/SlaInstance";
import { escalationRuleResolver } from "./escalationRuleResolver";
import { ticketsService, RequestMeta } from "../tickets/tickets.service";
import { logger } from "../../config/logger";

/** Automatic escalation has no HTTP request behind it — same "no real client to attribute this to" reasoning `tickets.service.ts`'s `SYSTEM_ESCALATION_ACTOR` documents for the actor half of this. */
const SYSTEM_META: RequestMeta = { ipAddress: null, userAgent: null };

function scopeOf(customer: Customer, ticket: Ticket) {
  return {
    slaPolicyId: ticket.slaPolicyId ?? null,
    fromSupportLevelId: ticket.supportLevelId ?? null,
    customerId: customer.id,
    applicationId: ticket.applicationId,
    priorityId: ticket.priorityId,
    severityId: ticket.severityId,
  };
}

/**
 * Resolves the single best-matching active `EscalationRule` for `triggerType`
 * against this ticket's current scope (its SLA policy + current support
 * level — both independently nullable dimensions, per
 * `escalationRuleResolver.ts`) and, if one exists, hands off to
 * `ticketsService.autoEscalateTicket`. That method is where every actual
 * "should this fire" guard lives (already-at-target no-op, max-level cap),
 * so this function is deliberately thin: resolve, then delegate.
 */
async function fireIfMatched(
  tenantDs: DataSource,
  customer: Customer,
  ticket: Ticket,
  triggerType: EscalationTriggerType,
): Promise<void> {
  const rule = await escalationRuleResolver.resolve(triggerType as Exclude<EscalationTriggerType, "MANUAL">, scopeOf(customer, ticket));
  if (!rule) return;

  await ticketsService.autoEscalateTicket(
    tenantDs,
    customer,
    ticket.id,
    rule.targetSupportGroup.id,
    { id: rule.id, name: rule.name, triggerType },
    SYSTEM_META,
  );
}

export const escalationEvaluator = {
  /**
   * Sprint 25 (Automatic Escalation) — called from `sla-worker.ts`
   * immediately after `writeEventOnce` newly writes a `SLA_WARNING` or
   * `SLA_BREACH` `SlaEvent` for one dimension of one instance (never for a
   * duplicate/no-op write — `writeEventOnce`'s own return value is exactly
   * that "is this new" signal, so a rule tied to one of these two trigger
   * types fires at most once per threshold crossing, the same idempotency
   * shape the SLA worker's own warning/breach events already rely on).
   */
  async evaluateEventTrigger(
    tenantDs: DataSource,
    customer: Customer,
    ticket: Ticket,
    triggerType: Extract<EscalationTriggerType, "SLA_WARNING" | "SLA_BREACH">,
  ): Promise<void> {
    try {
      await fireIfMatched(tenantDs, customer, ticket, triggerType);
    } catch (err) {
      logger.error("Escalation evaluator: failed to evaluate an event-triggered rule — continuing", {
        ticketId: ticket.id,
        triggerType,
        error: err instanceof Error ? err.message : err,
      });
    }
  },

  /**
   * Sprint 25 (Automatic Escalation) — called once per tick for every
   * dimension currently in `BREACHED` state, whether it just breached this
   * tick or has sat breached for a while. Unlike `SLA_WARNING`/`SLA_BREACH`,
   * a `BREACH_DURATION` rule fires N minutes *after* the breach itself, so
   * it has no "a new event was just written" signal to hang off of — it
   * must be actively re-checked every tick against how long ago the breach
   * `SlaEvent` occurred (development plan §2 Sprint 25's own scoping).
   *
   * Idempotency for this trigger type comes entirely from
   * `autoEscalateTicket`'s "already at target group" no-op: once a
   * `BREACH_DURATION` rule fires, the ticket leaves that rule's matching
   * scope (it's now routed to the target group), so every later tick's
   * `escalateTicket` call becomes a silent no-op even though "breached for
   * >= N minutes" stays true forever afterward. No separate "have I already
   * fired this breach-duration escalation" tracking table is needed on top
   * of that — the same judgment call this sprint's development-plan note
   * makes about not over-building idempotency machinery beyond what the
   * existing schema already provides for free.
   */
  async evaluateBreachDuration(
    tenantDs: DataSource,
    customer: Customer,
    ticket: Ticket,
    instance: SlaInstance,
    dimension: "response" | "resolution",
    now: Date,
  ): Promise<void> {
    try {
      const breachEventType: SlaEventType = dimension === "response" ? "RESPONSE_BREACH" : "RESOLUTION_BREACH";

      const rule = await escalationRuleResolver.resolve("BREACH_DURATION", scopeOf(customer, ticket));
      if (!rule || rule.breachDurationMinutes == null) return;

      // `@Unique(["slaInstance", "eventType", "threshold"])` with breach
      // events always written at `threshold: 0` (SlaEvent.ts's own doc
      // comment) means there is exactly one row to find here, not a list.
      const breachEvent = await tenantDs
        .getRepository(SlaEvent)
        .findOne({ where: { slaInstance: { id: instance.id }, eventType: breachEventType, threshold: 0 } });
      if (!breachEvent) return;

      const elapsedMinutes = (now.getTime() - breachEvent.occurredAt.getTime()) / 60000;
      if (elapsedMinutes < rule.breachDurationMinutes) return;

      await ticketsService.autoEscalateTicket(
        tenantDs,
        customer,
        ticket.id,
        rule.targetSupportGroup.id,
        { id: rule.id, name: rule.name, triggerType: "BREACH_DURATION" },
        SYSTEM_META,
      );
    } catch (err) {
      logger.error("Escalation evaluator: failed to evaluate a breach-duration rule — continuing", {
        ticketId: ticket.id,
        dimension,
        error: err instanceof Error ? err.message : err,
      });
    }
  },
};
