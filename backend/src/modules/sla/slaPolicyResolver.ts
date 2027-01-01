import { AppDataSource } from "../../database/data-source";
import { SlaPolicy } from "../../entities/master/SlaPolicy";
import { SlaPolicyRule } from "../../entities/master/SlaPolicyRule";
import { businessCalendarsRepository } from "../business-calendars/business-calendars.repository";
import { loadCalendarConfig } from "../business-calendars/calendarConfig";
import { businessHoursCalculator, NoWorkingTimeError } from "../business-calendars/businessHoursCalculator";
import { slaPoliciesRepository } from "./sla-policies.repository";
import { logger } from "../../config/logger";

export interface SlaScopeInput {
  customerId: string;
  applicationId: string;
  ticketTypeId: string;
  severityId: string;
  priorityId: string;
}

export interface ResolvedSla {
  slaPolicyId: string;
  slaPolicyVersionId: string;
  responseTimeMinutes: number;
  resolutionTimeMinutes: number;
  responseDueAt: Date;
  resolutionDueAt: Date;
  /** Snapshotted on the instance so a later pause is extended in the same kind of time. */
  calculationMode?: string;
  businessCalendarId?: string | null;
}

/**
 * Phase 2 PRD — Sprint 21's policy-precedence scheme. `SlaPolicy` scope
 * fields are deliberately allowed to overlap (SlaPolicy.ts's own doc
 * comment: "resolving which one wins ... is the policy resolver's job"),
 * and neither the PRD nor the development plan pins down a specific
 * ranking — this weighting is this sprint's documented judgment call, not a
 * requirement:
 *
 *   customer match  -> 8
 *   application match -> 4
 *   ticketType match -> 2
 *   severity match  -> 1
 *
 * Strictly descending powers of two so that matching one *more significant*
 * dimension always outranks matching every less-significant dimension
 * combined (e.g. a customer-only policy, score 8, beats an
 * application+ticketType+severity policy, score 7) — there is no
 * "3 out of 4 fields" tie a wrong ranking could produce. The order itself
 * (customer > application > ticketType > severity) follows this project's
 * own domain framing: an SLA is fundamentally a per-*customer* contract
 * first, narrowed by which application/ticket type/severity it names.
 * `Priority` is not a scope dimension at all (see `SlaPolicy.ts`) — it's
 * what selects the `SlaPolicyRule` *within* whichever policy wins.
 */
function specificityScore(policy: SlaPolicy): number {
  let score = 0;
  if (policy.customer) score += 8;
  if (policy.application) score += 4;
  if (policy.ticketType) score += 2;
  if (policy.severity) score += 1;
  return score;
}

function matchesScope(policy: SlaPolicy, scope: SlaScopeInput): boolean {
  if (policy.customer && policy.customer.id !== scope.customerId) return false;
  if (policy.application && policy.application.id !== scope.applicationId) return false;
  if (policy.ticketType && policy.ticketType.id !== scope.ticketTypeId) return false;
  if (policy.severity && policy.severity.id !== scope.severityId) return false;
  return true;
}

/**
 * Phase 2 PRD — Sprint 21's `SlaPolicyResolver`: given a new ticket's scope
 * and priority, picks the single best-matching active `SlaPolicy`, reads
 * its *current* version's rule for that priority, and computes the two due
 * dates. Read-only against the master store — the caller
 * (tickets.service.ts's `create()`) is responsible for snapshotting the
 * result into a tenant-store `SlaInstance` inside its own transaction, and
 * for never letting a failure here block ticket creation (development plan
 * §1.1's "side-effect never blocks the primary mutation" discipline,
 * already applied to notifications in Sprint 8 and the support ticket index
 * in Sprint 5).
 *
 * All active `SlaPolicy` rows are loaded and filtered/ranked in application
 * code rather than expressed as one SQL query — this table is small,
 * admin-authored configuration (not per-ticket data), and the "any of four
 * independently-nullable scope dimensions" matching logic is exactly the
 * kind of engine-sensitive-if-pushed-into-SQL, trivial-in-JS logic this
 * codebase already keeps out of the database (see
 * `businessHoursCalculator.ts`'s and `dashboards.service.ts`'s own doc
 * comments for the same reasoning).
 */
export const slaPolicyResolver = {
  async resolve(scope: SlaScopeInput, startAt: Date): Promise<ResolvedSla | null> {
    const policies = await AppDataSource.getRepository(SlaPolicy).find({
      where: { isActive: true },
      relations: { customer: true, application: true, ticketType: true, severity: true },
    });

    const candidates = policies
      .filter((p) => matchesScope(p, scope))
      .filter((p) => (!p.effectiveFrom || p.effectiveFrom <= startAt) && (!p.effectiveTo || p.effectiveTo >= startAt))
      .sort((a, b) => {
        const scoreDiff = specificityScore(b) - specificityScore(a);
        if (scoreDiff !== 0) return scoreDiff;
        // Tie-break for two equally-specific active policies (a real config
        // ambiguity — an admin should deactivate one — but ticket creation
        // can't block on that): most recently created wins, a simple,
        // deterministic rule with no PRD-specified alternative.
        return b.createdAt.getTime() - a.createdAt.getTime();
      });

    for (const policy of candidates) {
      const version = await slaPoliciesRepository.findCurrentVersion(policy.id);
      // An active policy with no current version shouldn't happen
      // (`activate()` requires one), but guards a race with a concurrent
      // policy edit rather than throwing.
      if (!version) continue;

      const rule = await AppDataSource.getRepository(SlaPolicyRule).findOne({
        where: { slaPolicyVersion: { id: version.id }, priority: { id: scope.priorityId } },
      });
      // This policy's current version has no rule for this ticket's
      // priority — fall through to the next-best-matching policy rather
      // than leaving the ticket with no SLA at all just because the
      // top-ranked policy is incomplete for this one priority.
      if (!rule) continue;

      try {
        let responseDueAt: Date;
        let resolutionDueAt: Date;
        let usedCalendarId: string | null = null;

        if (version.calculationMode === "business_hours") {
          const calendarId = version.businessCalendar?.id ?? (await businessCalendarsRepository.findDefault())?.id;
          if (!calendarId) {
            logger.error("SLA resolution: business_hours policy version has no calendar and no default calendar exists", {
              policyId: policy.id,
              versionId: version.id,
            });
            continue;
          }
          const config = await loadCalendarConfig(calendarId);
          if (!config) continue;
          usedCalendarId = calendarId;
          responseDueAt = businessHoursCalculator.addBusinessMinutes(startAt, rule.responseTimeMinutes, config);
          resolutionDueAt = businessHoursCalculator.addBusinessMinutes(startAt, rule.resolutionTimeMinutes, config);
        } else {
          responseDueAt = new Date(startAt.getTime() + rule.responseTimeMinutes * 60000);
          resolutionDueAt = new Date(startAt.getTime() + rule.resolutionTimeMinutes * 60000);
        }

        return {
          slaPolicyId: policy.id,
          slaPolicyVersionId: version.id,
          responseTimeMinutes: rule.responseTimeMinutes,
          resolutionTimeMinutes: rule.resolutionTimeMinutes,
          responseDueAt,
          resolutionDueAt,
          calculationMode: version.calculationMode,
          businessCalendarId: usedCalendarId,
        };
      } catch (err) {
        // A misconfigured calendar (NoWorkingTimeError) or any other
        // due-date computation failure disqualifies just this candidate —
        // try the next-best-matching policy instead of giving up entirely.
        logger.error("SLA resolution: due-date calculation failed for a candidate policy, trying the next match", {
          policyId: policy.id,
          versionId: version.id,
          isNoWorkingTimeError: err instanceof NoWorkingTimeError,
          error: err instanceof Error ? err.message : err,
        });
        continue;
      }
    }

    return null;
  },
};
