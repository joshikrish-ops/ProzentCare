import { Ticket } from "../../entities/tenant/Ticket";

/** PRD §12.3 — safe, typed operators. Definitions are data; nothing is ever executed as code. */
export const OPERATORS = [
  "equals", "notEquals", "contains", "notContains", "startsWith", "endsWith",
  "greaterThan", "lessThan", "greaterOrEqual", "lessOrEqual", "isEmpty", "isNotEmpty", "in", "notIn", "between",
] as const;
export type Operator = (typeof OPERATORS)[number];

export type Condition =
  | { all: Condition[] }
  | { any: Condition[] }
  | { field: string; operator: Operator; value?: unknown };

export function parseJson<T>(json: string | null | undefined): T | null {
  if (!json) return null;
  try {
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

const empty = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
const text = (v: unknown) => String(v ?? "").toLowerCase();

/** Numbers compare as numbers; anything else (ISO dates included) as text. */
function compare(a: unknown, b: unknown): number {
  const x = Number(a);
  const y = Number(b);
  if (!empty(a) && !empty(b) && Number.isFinite(x) && Number.isFinite(y)) return x - y;
  return text(a).localeCompare(text(b));
}

export function evaluateCondition(condition: Condition, facts: Record<string, unknown>): boolean {
  if ("all" in condition) return condition.all.every((c) => evaluateCondition(c, facts));
  if ("any" in condition) return condition.any.some((c) => evaluateCondition(c, facts));

  const actual = facts[condition.field];
  const expected = condition.value;
  const list = Array.isArray(expected) ? expected : [expected];
  const has = () => (Array.isArray(actual) ? actual.some((a) => text(a) === text(expected)) : text(actual).includes(text(expected)));

  switch (condition.operator) {
    case "equals": return text(actual) === text(expected);
    case "notEquals": return text(actual) !== text(expected);
    case "contains": return has();
    case "notContains": return !has();
    case "startsWith": return text(actual).startsWith(text(expected));
    case "endsWith": return text(actual).endsWith(text(expected));
    case "greaterThan": return !empty(actual) && compare(actual, expected) > 0;
    case "lessThan": return !empty(actual) && compare(actual, expected) < 0;
    case "greaterOrEqual": return !empty(actual) && compare(actual, expected) >= 0;
    case "lessOrEqual": return !empty(actual) && compare(actual, expected) <= 0;
    case "isEmpty": return empty(actual);
    case "isNotEmpty": return !empty(actual);
    case "in": return list.some((v) => text(v) === text(actual));
    case "notIn": return !list.some((v) => text(v) === text(actual));
    case "between": return !empty(actual) && list.length === 2 && compare(actual, list[0]) >= 0 && compare(actual, list[1]) <= 0;
    default: return false;
  }
}

export function ticketFacts(ticket: Ticket): Record<string, unknown> {
  const facts: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(ticket)) {
    facts[key] = value instanceof Date ? value.toISOString() : value;
  }
  return facts;
}
