/** PRD Phase 3 §8.2 — every weight exceeds the sum of all lower ones, so selection never ties between different selector sets. */
export const SELECTOR_WEIGHTS = {
  customerId: 64,
  applicationId: 32,
  applicationModuleId: 16,
  ticketTypeId: 8,
  categoryId: 4,
  priorityId: 2,
  severityId: 1,
} as const;

export type SelectorKey = keyof typeof SELECTOR_WEIGHTS;
export const SELECTOR_KEYS = Object.keys(SELECTOR_WEIGHTS) as SelectorKey[];
export type Selectors = Partial<Record<SelectorKey, string | null>>;

export function specificity(selectors: Selectors): number {
  return SELECTOR_KEYS.reduce((score, key) => score + (selectors[key] ? SELECTOR_WEIGHTS[key] : 0), 0);
}

export function matches(selectors: Selectors, ticket: Selectors): boolean {
  return SELECTOR_KEYS.every((key) => !selectors[key] || selectors[key] === ticket[key]);
}

export function sameScope(a: Selectors, b: Selectors): boolean {
  return SELECTOR_KEYS.every((key) => (a[key] ?? null) === (b[key] ?? null));
}

export function pickWorkflow<T extends Selectors>(candidates: T[], ticket: Selectors): T | null {
  return candidates.filter((c) => matches(c, ticket)).sort((a, b) => specificity(b) - specificity(a))[0] ?? null;
}
