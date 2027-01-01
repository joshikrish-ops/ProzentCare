import type { Json } from "../../services/phase3.service";

/** Mirrors backend modules/workflow/conditions.ts so a form reacts as the server will judge it. */
export function matches(condition: Json | null | undefined, facts: Json): boolean {
  if (!condition) return true;
  if (condition.all) return condition.all.every((c: Json) => matches(c, facts));
  if (condition.any) return condition.any.some((c: Json) => matches(c, facts));
  const actual = facts[condition.field];
  const expected = condition.value;
  const list = Array.isArray(expected) ? expected : [expected];
  const empty = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
  const text = (v: unknown) => String(v ?? "").toLowerCase();
  const compare = (a: unknown, b: unknown) => (!empty(a) && !empty(b) && Number.isFinite(Number(a)) && Number.isFinite(Number(b)) ? Number(a) - Number(b) : text(a).localeCompare(text(b)));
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
