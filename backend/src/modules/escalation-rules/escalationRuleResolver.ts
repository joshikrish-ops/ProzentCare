import { AppDataSource } from "../../database/data-source";
import { EscalationRule, EscalationTriggerType } from "../../entities/master/EscalationRule";

export interface EscalationScopeInput {
  slaPolicyId: string | null;
  fromSupportLevelId: string | null;
  customerId?: string | null;
  applicationId?: string | null;
  priorityId?: string | null;
  severityId?: string | null;
}

/**
 * A rule may narrow by any of these; an unset one matches everything. Weights are
 * powers of two so a rule naming a more important dimension always outranks any
 * combination of lesser ones; equal scores go to the newest rule.
 */
const SCOPE_WEIGHTS = { customerId: 32, applicationId: 16, priorityId: 8, severityId: 4 } as const;
const SCOPE_KEYS = Object.keys(SCOPE_WEIGHTS) as Array<keyof typeof SCOPE_WEIGHTS>;

function specificityScore(rule: EscalationRule): number {
  let score = SCOPE_KEYS.reduce((sum, key) => sum + (rule[key] ? SCOPE_WEIGHTS[key] : 0), 0);
  if (rule.slaPolicy) score += 2;
  if (rule.fromSupportLevel) score += 1;
  return score;
}

function matchesScope(rule: EscalationRule, scope: EscalationScopeInput): boolean {
  if (SCOPE_KEYS.some((key) => rule[key] && rule[key] !== scope[key])) return false;
  if (rule.slaPolicy && rule.slaPolicy.id !== scope.slaPolicyId) return false;
  if (rule.fromSupportLevel && rule.fromSupportLevel.id !== scope.fromSupportLevelId) return false;
  return true;
}

export const escalationRuleResolver = {
  /**
   * `triggerType` narrows to rules of exactly that trigger kind — a
   * `SLA_WARNING` signal never matches a `BREACH_DURATION` rule, since
   * those need a persisted breach duration this resolver doesn't compute
   * (see `escalationEvaluator.ts`'s own `evaluateBreachDurations`, which
   * calls this resolver once it already knows a candidate qualifies).
   * `MANUAL` is deliberately excluded from every caller — that trigger type
   * exists only for Sprint 24's own explicit escalation dialog, never for
   * automatic evaluation.
   */
  async resolve(triggerType: Exclude<EscalationTriggerType, "MANUAL">, scope: EscalationScopeInput): Promise<EscalationRule | null> {
    const rules = await AppDataSource.getRepository(EscalationRule).find({
      where: { isActive: true, triggerType },
      relations: { slaPolicy: true, fromSupportLevel: true, targetSupportGroup: { supportLevel: true } },
    });

    const candidates = rules.filter((r) => matchesScope(r, scope)).sort((a, b) => {
      const scoreDiff = specificityScore(b) - specificityScore(a);
      if (scoreDiff !== 0) return scoreDiff;
      return b.createdAt.getTime() - a.createdAt.getTime();
    });

    return candidates[0] ?? null;
  },
};
