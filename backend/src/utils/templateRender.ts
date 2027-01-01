/**
 * PRD §28's `{{variableName}}` substitution, shared by every notification
 * template (`modules/notifications/notifications.templates.ts`). Deliberately
 * NOT a templating library (Handlebars/Mustache/etc.) — every Phase 1
 * template is a flat `{{var}}` string with no loops/conditionals/partials,
 * so a one-line `replace()` covers the actual requirement without a new
 * dependency and its own escaping/injection surface to reason about.
 *
 * An unknown `{{var}}` (a typo in a template, or a variable the caller
 * forgot to pass) renders as an empty string rather than leaving the
 * literal `{{var}}` in the sent email — a missing value is a bug to fix in
 * this file's callers, but a customer-facing email should never show raw
 * template syntax either way.
 */
export function renderTemplate(template: string, variables: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, name: string) =>
    Object.prototype.hasOwnProperty.call(variables, name) ? variables[name] : "",
  );
}

/**
 * Minimal HTML-escaping for values interpolated into an HTML email body —
 * every template variable here is either app-controlled (a ticket number,
 * an engineer's name resolved from the database) or free text a user typed
 * into a ticket summary/comment, so this is the one place that free text
 * gets neutralized before it lands inside `<td>`/`<p>` markup.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
