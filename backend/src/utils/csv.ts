/**
 * A from-scratch CSV serializer — no dependency added, per this codebase's
 * "no new library for something this small" convention (see the
 * notifications module's own hand-rolled `{{var}}` substitution instead of
 * a templating library). RFC 4180 quoting: a field is wrapped in double
 * quotes, and quoted, only when it contains a comma, a double quote, or a
 * newline; an embedded double quote is escaped by doubling it. `\r\n` line
 * endings, since that's what RFC 4180 specifies and what Excel expects.
 */
/**
 * "CSV/formula injection" (OWASP): a field starting with `=`, `+`, `-`, or
 * `@` is interpreted as a formula the moment the export is opened in
 * Excel/Sheets/LibreOffice — RFC 4180 has no opinion on this since it's a
 * spreadsheet-application behavior, not a CSV-format one, but this
 * codebase's exports include values with a real, if indirect, path from
 * user input (a Customer/User/Category display name ends up in the audit
 * log's old/new-value columns), so it's treated as a real Sprint 10
 * security-testing finding rather than an accepted risk. Found and fixed
 * here, not just documented — see csv.test.ts's formula-injection case.
 * The standard mitigation is a leading `'`: every affected spreadsheet
 * application renders a `'`-prefixed cell as literal text instead of
 * evaluating it, and quoting the field (below) keeps the prefix from being
 * trimmed by a reader that strips leading/trailing whitespace.
 */
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;

function escapeCsvField(value: unknown): string {
  if (value === null || value === undefined) return "";
  let str = String(value);
  const needsFormulaGuard = FORMULA_TRIGGER.test(str);
  if (needsFormulaGuard) str = `'${str}`;
  if (needsFormulaGuard || /[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: unknown[][]): string {
  const lines = [headers.map(escapeCsvField).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCsvField).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}
