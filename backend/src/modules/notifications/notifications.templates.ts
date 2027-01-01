import { AppDataSource } from "../../database/data-source";
import { EmailTemplate } from "../../entities/master/EmailTemplate";
import { escapeHtml, renderTemplate } from "../../utils/templateRender";
import { logger } from "../../config/logger";
import { NotificationEvent, NOTIFICATION_EVENTS } from "./notifications.types";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

/**
 * One shared visual wrapper so all templates below look like they come from
 * the same product, rather than each hand-rolling its own `<table>` layout
 * — the html-email equivalent of this app's shared `Button`/`Toast`
 * components (dev-standards: build shared UI once, not per screen). Inline
 * styles only: most email clients strip `<style>` blocks or a `<head>`
 * entirely, so anything not inlined is not portable across inboxes the way
 * this app's own UI needs to be portable across browsers. Applied at
 * render time (not stored in `DEFAULT_TEMPLATES`/`email_templates`), so an
 * admin editing a template's body only ever edits its actual message, never
 * this shared chrome.
 */
function wrapEmail(bodyHtml: string): string {
  return `<!doctype html>
<html>
  <body style="margin:0;padding:0;background-color:#f4f5f7;font-family:Arial,Helvetica,sans-serif;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f5f7;padding:24px 0;">
      <tr>
        <td align="center">
          <table role="presentation" width="480" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:8px;overflow:hidden;">
            <tr>
              <td style="background-color:#4f46e5;padding:16px 24px;">
                <span style="color:#ffffff;font-size:16px;font-weight:bold;">ProzentServe</span>
              </td>
            </tr>
            <tr>
              <td style="padding:24px;color:#1f2937;font-size:14px;line-height:1.6;">
                ${bodyHtml}
              </td>
            </tr>
            <tr>
              <td style="padding:16px 24px;background-color:#f9fafb;color:#9ca3af;font-size:12px;">
                This is an automated message from ProzentServe — please do not reply directly to this email.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function paragraphs(lines: string[]): string {
  return lines.map((line) => `<p style="margin:0 0 12px;">${line}</p>`).join("\n");
}

export interface RawTemplate {
  subject: string;
  bodyHtml: string;
  bodyText: string;
}

export interface DefaultTemplate extends RawTemplate {
  /** A short, human label for the admin UI — e.g. "Ticket Created." */
  label: string;
  /** Every `{{variable}}` name this event's default template actually substitutes, so the admin UI can show them as a reference without guessing or drifting out of sync with the real template. */
  variables: string[];
}

/**
 * PRD gap-fix (§31 "Configurable templates", §36's `email_templates`
 * entity) — see `claude/ProzentCare_PRD_Gap_Analysis.md` gap #5. Every
 * template body is now a plain `{{variable}}` string (dev-standards
 * `templateRender.ts`'s existing substitution, previously used only for
 * `subject`/`text` — `html` used raw JS template-literal interpolation
 * instead). Unifying both onto `{{}}` syntax is what makes a template
 * editable as plain text in an admin UI/DB row rather than requiring a code
 * change — this refactor is also, incidentally, a genuine simplification:
 * one substitution mechanism instead of two.
 *
 * This object is the fallback (and the only source) for any event with no
 * `email_templates` row — see `renderNotificationEmail()` below — so every
 * template keeps working exactly as before this gap was fixed on a fresh
 * install with an empty `email_templates` table.
 */
const DEFAULT_TEMPLATES: Record<NotificationEvent, DefaultTemplate> = {
  [NOTIFICATION_EVENTS.TICKET_CREATED]: {
    label: "Ticket Created",
    subject: "Ticket {{ticketNumber}} created — {{ticketSummary}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "Your ticket <strong>{{ticketNumber}}</strong> has been created and logged with our support team.",
      "<strong>Application:</strong> {{applicationName}}<br/><strong>Summary:</strong> {{ticketSummary}}",
      "We'll notify you here as soon as there's an update.",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nYour ticket {{ticketNumber}} has been created and logged with our support team.\n\nApplication: {{applicationName}}\nSummary: {{ticketSummary}}\n\nWe'll notify you as soon as there's an update.",
    variables: ["recipientName", "ticketNumber", "ticketSummary", "applicationName"],
  },

  [NOTIFICATION_EVENTS.TICKET_ASSIGNED]: {
    label: "Ticket Assigned",
    subject: "Ticket {{ticketNumber}} has been assigned to you",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "Ticket <strong>{{ticketNumber}}</strong> has been assigned to you.",
      "<strong>Customer:</strong> {{customerName}}<br/><strong>Application:</strong> {{applicationName}}<br/><strong>Summary:</strong> {{ticketSummary}}",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nTicket {{ticketNumber}} has been assigned to you.\n\nCustomer: {{customerName}}\nApplication: {{applicationName}}\nSummary: {{ticketSummary}}",
    variables: ["recipientName", "ticketNumber", "customerName", "applicationName", "ticketSummary"],
  },

  [NOTIFICATION_EVENTS.TICKET_REASSIGNED]: {
    label: "Ticket Reassigned",
    subject: "Ticket {{ticketNumber}} has been reassigned to you",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "Ticket <strong>{{ticketNumber}}</strong> has been reassigned to you.",
      "<strong>Customer:</strong> {{customerName}}<br/><strong>Application:</strong> {{applicationName}}<br/><strong>Summary:</strong> {{ticketSummary}}",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nTicket {{ticketNumber}} has been reassigned to you.\n\nCustomer: {{customerName}}\nApplication: {{applicationName}}\nSummary: {{ticketSummary}}",
    variables: ["recipientName", "ticketNumber", "customerName", "applicationName", "ticketSummary"],
  },

  [NOTIFICATION_EVENTS.TICKET_UPDATED]: {
    label: "Ticket Updated",
    subject: "Ticket {{ticketNumber}} has been updated",
    bodyHtml: paragraphs(["Hello {{recipientName}},", "Ticket <strong>{{ticketNumber}}</strong> ({{applicationName}}) has had its details updated by our support team."]),
    bodyText: "Hello {{recipientName}},\n\nTicket {{ticketNumber}} ({{applicationName}}) has had its details updated by our support team.",
    variables: ["recipientName", "ticketNumber", "applicationName"],
  },

  [NOTIFICATION_EVENTS.COMMENT_ADDED]: {
    label: "Comment Added",
    subject: "New reply on ticket {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "{{authorName}} added a new comment on ticket <strong>{{ticketNumber}}</strong>:",
      '<em>"{{commentPreview}}"</em>',
    ]),
    bodyText: 'Hello {{recipientName}},\n\n{{authorName}} added a new comment on ticket {{ticketNumber}}:\n\n"{{commentPreview}}"',
    variables: ["recipientName", "authorName", "ticketNumber", "commentPreview"],
  },

  [NOTIFICATION_EVENTS.TICKET_STATUS_CHANGED]: {
    label: "Ticket Status Changed",
    subject: "Ticket {{ticketNumber}} status changed to {{statusName}}",
    bodyHtml: paragraphs(["Hello {{recipientName}},", "Ticket <strong>{{ticketNumber}}</strong> is now <strong>{{statusName}}</strong>."]),
    bodyText: "Hello {{recipientName}},\n\nTicket {{ticketNumber}} is now {{statusName}}.",
    variables: ["recipientName", "ticketNumber", "statusName"],
  },

  [NOTIFICATION_EVENTS.TICKET_RESOLVED]: {
    label: "Ticket Resolved",
    subject: "Ticket {{ticketNumber}} has been resolved",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "Good news — ticket <strong>{{ticketNumber}}</strong> ({{applicationName}}) has been marked resolved.",
      "If the issue isn't fully fixed, you can reopen it from your ticket details page.",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nGood news — ticket {{ticketNumber}} ({{applicationName}}) has been marked resolved.\n\nIf the issue isn't fully fixed, you can reopen it from your ticket details page.",
    variables: ["recipientName", "ticketNumber", "applicationName"],
  },

  [NOTIFICATION_EVENTS.TICKET_CLOSED]: {
    label: "Ticket Closed",
    subject: "Ticket {{ticketNumber}} has been closed",
    bodyHtml: paragraphs(["Hello {{recipientName}},", "Ticket <strong>{{ticketNumber}}</strong> has been closed."]),
    bodyText: "Hello {{recipientName}},\n\nTicket {{ticketNumber}} has been closed.",
    variables: ["recipientName", "ticketNumber"],
  },

  [NOTIFICATION_EVENTS.TICKET_REOPENED]: {
    label: "Ticket Reopened",
    subject: "Ticket {{ticketNumber}} has been reopened",
    bodyHtml: paragraphs(["Hello {{recipientName}},", "Ticket <strong>{{ticketNumber}}</strong> for {{customerName}} has been reopened and needs another look."]),
    bodyText: "Hello {{recipientName}},\n\nTicket {{ticketNumber}} for {{customerName}} has been reopened and needs another look.",
    variables: ["recipientName", "ticketNumber", "customerName"],
  },

  [NOTIFICATION_EVENTS.PASSWORD_RESET]: {
    label: "Password Reset",
    subject: "Reset your ProzentServe password",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "We received a request to reset your password. This link expires in {{expiresInMinutes}} minutes:",
      '<a href="{{resetUrl}}" style="color:#4f46e5;">{{resetUrl}}</a>',
      "If you didn't request this, you can safely ignore this email.",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nWe received a request to reset your password. This link expires in {{expiresInMinutes}} minutes:\n\n{{resetUrl}}\n\nIf you didn't request this, you can safely ignore this email.",
    variables: ["recipientName", "expiresInMinutes", "resetUrl"],
  },

  /** PRD gap-fix (§9 "Pending" status) — sent instead of a password when an admin creates a user with none; the link is the same reset-password link `PASSWORD_RESET` uses (auth.service.ts's `resetPassword` flips "pending" -> "active" on completion). */
  [NOTIFICATION_EVENTS.ACCOUNT_SETUP]: {
    label: "Account Setup Invite",
    subject: "Set up your ProzentServe account",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "An administrator created a ProzentServe account for you. Set your password to finish activating it — this link expires in {{expiresInMinutes}} minutes:",
      '<a href="{{resetUrl}}" style="color:#4f46e5;">{{resetUrl}}</a>',
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nAn administrator created a ProzentServe account for you. Set your password to finish activating it — this link expires in {{expiresInMinutes}} minutes:\n\n{{resetUrl}}",
    variables: ["recipientName", "expiresInMinutes", "resetUrl"],
  },

  /** Sprint 25 (Automatic Escalation) — sent to every member of the target support group, whether the escalation was triggered manually or by a matching `EscalationRule`. */
  [NOTIFICATION_EVENTS.TICKET_ESCALATED]: {
    label: "Ticket Escalated",
    subject: "Ticket {{ticketNumber}} escalated to {{groupName}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "Ticket <strong>{{ticketNumber}}</strong> for {{customerName}} has been escalated to <strong>{{groupName}}</strong> ({{triggerLabel}}).",
      "<strong>Summary:</strong> {{ticketSummary}}",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nTicket {{ticketNumber}} for {{customerName}} has been escalated to {{groupName}} ({{triggerLabel}}).\n\nSummary: {{ticketSummary}}",
    variables: ["recipientName", "ticketNumber", "customerName", "groupName", "triggerLabel", "ticketSummary", "priority", "escalationReason", "applicationName", "severity", "slaPolicy", "slaRemainingTime", "supportLevel", "assignedEngineer", "ticketUrl"],
  },
  [NOTIFICATION_EVENTS.MANUAL_ESCALATION]: {
    label: "Manual Escalation",
    subject: "Ticket {{ticketNumber}} manually escalated to {{groupName}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "Ticket <strong>{{ticketNumber}}</strong> for {{customerName}} has been manually escalated to <strong>{{groupName}}</strong>.",
      "<strong>Reason:</strong> {{escalationReason}}<br><strong>Summary:</strong> {{ticketSummary}}",
      '<a href="{{ticketUrl}}">Open the ticket</a>',
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nTicket {{ticketNumber}} for {{customerName}} has been manually escalated to {{groupName}}.\n\nReason: {{escalationReason}}\nSummary: {{ticketSummary}}\n\n{{ticketUrl}}",
    variables: ["recipientName", "ticketNumber", "customerName", "groupName", "triggerLabel", "ticketSummary", "priority", "escalationReason", "applicationName", "severity", "slaPolicy", "slaRemainingTime", "supportLevel", "assignedEngineer", "ticketUrl"],
  },
  [NOTIFICATION_EVENTS.AUTO_CLOSE_SCHEDULED]: {
    label: "Auto-close Scheduled",
    subject: "Ticket {{ticketNumber}} will close on {{closeDate}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "Ticket <strong>{{ticketNumber}}</strong> is resolved and will close automatically on <strong>{{closeDate}}</strong>.",
      "If the issue is not fixed, open the ticket and choose Reopen.",
    ]),
    bodyText: "Hello {{recipientName}},\n\nTicket {{ticketNumber}} is resolved and will close automatically on {{closeDate}}.\n\nIf the issue is not fixed, open the ticket and choose Reopen.",
    variables: ["recipientName", "ticketNumber", "closeDate"],
  },
  [NOTIFICATION_EVENTS.APPROVAL_REQUESTED]: {
    label: "Approval Requested",
    subject: "Approval needed for ticket {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "Your approval <strong>{{approvalName}}</strong> is needed on ticket <strong>{{ticketNumber}}</strong>.",
    ]),
    bodyText: "Hello {{recipientName}},\n\nYour approval {{approvalName}} is needed on ticket {{ticketNumber}}.",
    variables: ["recipientName", "ticketNumber", "approvalName"],
  },
  [NOTIFICATION_EVENTS.APPROVAL_REMINDER]: {
    label: "Approval Reminder",
    subject: "Reminder: approval pending for ticket {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "The approval <strong>{{approvalName}}</strong> on ticket <strong>{{ticketNumber}}</strong> is still waiting for a decision.",
    ]),
    bodyText: "Hello {{recipientName}},\n\nThe approval {{approvalName}} on ticket {{ticketNumber}} is still waiting for a decision.",
    variables: ["recipientName", "ticketNumber", "approvalName"],
  },
  [NOTIFICATION_EVENTS.APPROVAL_DECIDED]: {
    label: "Approval Decision",
    subject: "Approval {{decision}} for ticket {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "The approval <strong>{{approvalName}}</strong> on ticket <strong>{{ticketNumber}}</strong> is now <strong>{{decision}}</strong>.",
    ]),
    bodyText: "Hello {{recipientName}},\n\nThe approval {{approvalName}} on ticket {{ticketNumber}} is now {{decision}}.",
    variables: ["recipientName", "ticketNumber", "approvalName", "decision"],
  },
  [NOTIFICATION_EVENTS.WORKFLOW_NOTICE]: {
    label: "Workflow Notice",
    subject: "Ticket {{ticketNumber}}: {{noticeTitle}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "{{noticeMessage}}",
    ]),
    bodyText: "Hello {{recipientName}},\n\n{{noticeMessage}}",
    variables: ["recipientName", "ticketNumber", "noticeTitle", "noticeMessage"],
  },
  [NOTIFICATION_EVENTS.SLA_STARTED]: {
    label: "SLA Started",
    subject: "[SLA Started] {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "The SLA on ticket <strong>{{ticketNumber}}</strong> has started.",
      "<strong>Customer:</strong> {{customerName}}<br><strong>Priority:</strong> {{priority}}<br><strong>SLA policy:</strong> {{slaPolicy}}<br><strong>Summary:</strong> {{ticketSummary}}",
      '<a href="{{ticketUrl}}">Open the ticket</a>',
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nThe SLA on ticket {{ticketNumber}} has started.\n\nCustomer: {{customerName}}\nPriority: {{priority}}\nSLA policy: {{slaPolicy}}\nSummary: {{ticketSummary}}\n\n{{ticketUrl}}",
    variables: ["recipientName", "ticketNumber", "customerName", "priority", "slaType", "slaDueTime", "ticketSummary", "applicationName", "severity", "slaPolicy", "slaRemainingTime", "supportLevel", "assignedEngineer", "ticketUrl"],
  },
  [NOTIFICATION_EVENTS.SLA_WARNING]: {
    label: "SLA Warning",
    subject: "[SLA Warning] {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "The {{slaType}} SLA on ticket <strong>{{ticketNumber}}</strong> is at risk.",
      "<strong>Customer:</strong> {{customerName}}<br><strong>Priority:</strong> {{priority}}<br><strong>SLA due:</strong> {{slaDueTime}}<br><strong>Summary:</strong> {{ticketSummary}}",
      '<a href="{{ticketUrl}}">Open the ticket</a>',
      "Please act before the due time.",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nThe {{slaType}} SLA on ticket {{ticketNumber}} is at risk.\n\nCustomer: {{customerName}}\nPriority: {{priority}}\nSLA due: {{slaDueTime}}\nSummary: {{ticketSummary}}\n\nPlease act before the due time.\n\n{{ticketUrl}}",
    variables: ["recipientName", "ticketNumber", "customerName", "priority", "slaType", "slaDueTime", "ticketSummary", "applicationName", "severity", "slaPolicy", "slaRemainingTime", "supportLevel", "assignedEngineer", "ticketUrl"],
  },
  [NOTIFICATION_EVENTS.SLA_CRITICAL_WARNING]: {
    label: "SLA Critical Warning",
    subject: "[SLA Critical Warning] {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "The {{slaType}} SLA on ticket <strong>{{ticketNumber}}</strong> is about to breach.",
      "<strong>Customer:</strong> {{customerName}}<br><strong>Priority:</strong> {{priority}}<br><strong>SLA due:</strong> {{slaDueTime}}<br><strong>Summary:</strong> {{ticketSummary}}",
      '<a href="{{ticketUrl}}">Open the ticket</a>',
      "Please act now.",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nThe {{slaType}} SLA on ticket {{ticketNumber}} is about to breach.\n\nCustomer: {{customerName}}\nPriority: {{priority}}\nSLA due: {{slaDueTime}}\nSummary: {{ticketSummary}}\n\nPlease act now.\n\n{{ticketUrl}}",
    variables: ["recipientName", "ticketNumber", "customerName", "priority", "slaType", "slaDueTime", "ticketSummary", "applicationName", "severity", "slaPolicy", "slaRemainingTime", "supportLevel", "assignedEngineer", "ticketUrl"],
  },
  [NOTIFICATION_EVENTS.SLA_BREACHED]: {
    label: "SLA Breached",
    subject: "[SLA Breached] {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "The {{slaType}} SLA on ticket <strong>{{ticketNumber}}</strong> has been breached.",
      "<strong>Customer:</strong> {{customerName}}<br><strong>Priority:</strong> {{priority}}<br><strong>SLA due:</strong> {{slaDueTime}}<br><strong>Summary:</strong> {{ticketSummary}}",
      '<a href="{{ticketUrl}}">Open the ticket</a>',
      "Please update the ticket and agree a recovery plan.",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nThe {{slaType}} SLA on ticket {{ticketNumber}} has been breached.\n\nCustomer: {{customerName}}\nPriority: {{priority}}\nSLA due: {{slaDueTime}}\nSummary: {{ticketSummary}}\n\nPlease update the ticket and agree a recovery plan.\n\n{{ticketUrl}}",
    variables: ["recipientName", "ticketNumber", "customerName", "priority", "slaType", "slaDueTime", "ticketSummary", "applicationName", "severity", "slaPolicy", "slaRemainingTime", "supportLevel", "assignedEngineer", "ticketUrl"],
  },
  [NOTIFICATION_EVENTS.SLA_COMPLETED]: {
    label: "SLA Completed",
    subject: "[SLA Completed] {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "The SLA on ticket <strong>{{ticketNumber}}</strong> is complete.",
      "<strong>Customer:</strong> {{customerName}}<br><strong>Priority:</strong> {{priority}}<br><strong>SLA due:</strong> {{slaDueTime}}<br><strong>Summary:</strong> {{ticketSummary}}",
      '<a href="{{ticketUrl}}">Open the ticket</a>',
      "No action is needed.",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nThe SLA on ticket {{ticketNumber}} is complete.\n\nCustomer: {{customerName}}\nPriority: {{priority}}\nSLA due: {{slaDueTime}}\nSummary: {{ticketSummary}}\n\nNo action is needed.\n\n{{ticketUrl}}",
    variables: ["recipientName", "ticketNumber", "customerName", "priority", "slaType", "slaDueTime", "ticketSummary", "applicationName", "severity", "slaPolicy", "slaRemainingTime", "supportLevel", "assignedEngineer", "ticketUrl"],
  },
  [NOTIFICATION_EVENTS.SLA_PAUSED]: {
    label: "SLA Paused",
    subject: "[SLA Paused] {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "The SLA on ticket <strong>{{ticketNumber}}</strong> is paused.",
      "<strong>Customer:</strong> {{customerName}}<br><strong>Priority:</strong> {{priority}}<br><strong>SLA due:</strong> {{slaDueTime}}<br><strong>Summary:</strong> {{ticketSummary}}",
      '<a href="{{ticketUrl}}">Open the ticket</a>',
      "No action is needed.",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nThe SLA on ticket {{ticketNumber}} is paused.\n\nCustomer: {{customerName}}\nPriority: {{priority}}\nSLA due: {{slaDueTime}}\nSummary: {{ticketSummary}}\n\nNo action is needed.\n\n{{ticketUrl}}",
    variables: ["recipientName", "ticketNumber", "customerName", "priority", "slaType", "slaDueTime", "ticketSummary", "applicationName", "severity", "slaPolicy", "slaRemainingTime", "supportLevel", "assignedEngineer", "ticketUrl"],
  },
  [NOTIFICATION_EVENTS.SLA_RESUMED]: {
    label: "SLA Resumed",
    subject: "[SLA Resumed] {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "The SLA on ticket <strong>{{ticketNumber}}</strong> is running again.",
      "<strong>Customer:</strong> {{customerName}}<br><strong>Priority:</strong> {{priority}}<br><strong>SLA due:</strong> {{slaDueTime}}<br><strong>Summary:</strong> {{ticketSummary}}",
      '<a href="{{ticketUrl}}">Open the ticket</a>',
      "Check the new due time.",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nThe SLA on ticket {{ticketNumber}} is running again.\n\nCustomer: {{customerName}}\nPriority: {{priority}}\nSLA due: {{slaDueTime}}\nSummary: {{ticketSummary}}\n\nCheck the new due time.\n\n{{ticketUrl}}",
    variables: ["recipientName", "ticketNumber", "customerName", "priority", "slaType", "slaDueTime", "ticketSummary", "applicationName", "severity", "slaPolicy", "slaRemainingTime", "supportLevel", "assignedEngineer", "ticketUrl"],
  },
  [NOTIFICATION_EVENTS.SLA_NOT_ASSIGNED]: {
    label: "No SLA Assigned",
    subject: "[No SLA Assigned] {{ticketNumber}}",
    bodyHtml: paragraphs([
      "Hello {{recipientName}},",
      "No SLA policy applies to ticket <strong>{{ticketNumber}}</strong>.",
      "<strong>Customer:</strong> {{customerName}}<br><strong>Priority:</strong> {{priority}}<br><strong>SLA due:</strong> {{slaDueTime}}<br><strong>Summary:</strong> {{ticketSummary}}",
      '<a href="{{ticketUrl}}">Open the ticket</a>',
      "Add or extend an SLA policy so tickets like this are covered.",
    ]),
    bodyText:
      "Hello {{recipientName}},\n\nNo SLA policy applies to ticket {{ticketNumber}}.\n\nCustomer: {{customerName}}\nPriority: {{priority}}\nSLA due: {{slaDueTime}}\nSummary: {{ticketSummary}}\n\nAdd or extend an SLA policy so tickets like this are covered.\n\n{{ticketUrl}}",
    variables: ["recipientName", "ticketNumber", "customerName", "priority", "slaType", "slaDueTime", "ticketSummary", "applicationName", "severity", "slaPolicy", "slaRemainingTime", "supportLevel", "assignedEngineer", "ticketUrl"],
  },
};

/** Every event this app sends, in a stable display order — used by both the admin listing and (indirectly) `renderNotificationEmail`'s type. */
export function listDefaultTemplates(): { event: NotificationEvent; template: DefaultTemplate }[] {
  return Object.values(NOTIFICATION_EVENTS).map((event) => ({ event, template: DEFAULT_TEMPLATES[event] }));
}

export function getDefaultTemplate(event: NotificationEvent): DefaultTemplate {
  return DEFAULT_TEMPLATES[event];
}

/**
 * The `email_templates` override lookup, called on every send. A DB hiccup
 * here must never be the reason a notification email doesn't go out — same
 * "never block the primary action on a side effect" posture as
 * `supportTicketIndexService`/`notificationService`'s own best-effort
 * writes — so any error just falls back to the code default, logged, not
 * thrown.
 */
async function findOverride(event: NotificationEvent): Promise<RawTemplate | null> {
  try {
    if (!AppDataSource.isInitialized) return null;
    const row = await AppDataSource.getRepository(EmailTemplate).findOne({ where: { event } });
    if (!row) return null;
    return { subject: row.subject, bodyHtml: row.bodyHtml, bodyText: row.bodyText };
  } catch (err) {
    logger.error("Failed to look up email template override — falling back to default", {
      event,
      error: err instanceof Error ? err.message : err,
    });
    return null;
  }
}

function renderFrom(raw: RawTemplate, variables: Record<string, string>): RenderedEmail {
  const escaped = Object.fromEntries(Object.entries(variables).map(([key, value]) => [key, escapeHtml(value)]));
  return {
    subject: renderTemplate(raw.subject, escaped),
    html: wrapEmail(renderTemplate(raw.bodyHtml, escaped)),
    text: renderTemplate(raw.bodyText, escaped),
  };
}

/**
 * Realistic stand-in values for every `{{variable}}` used across
 * `DEFAULT_TEMPLATES`, keyed by variable name rather than by event — most
 * variables (`recipientName`, `ticketNumber`, `applicationName`...) are
 * shared across several templates, so one map covers all of them without
 * repetition. Used only by the admin-preview path below; a real send always
 * goes through `renderNotificationEmail` with the actual values the calling
 * service resolved (a real customer name, a real ticket number, ...).
 */
const SAMPLE_VARIABLES: Record<string, string> = {
  recipientName: "Jordan Lee",
  ticketNumber: "TCK-2031",
  ticketSummary: "Dashboard fails to load after login",
  applicationName: "Prozent",
  customerName: "Acme Logistics",
  authorName: "Priya Nair",
  commentPreview: "I've attached the browser console log — looks like a timeout on the reports endpoint.",
  statusName: "In Progress",
  expiresInMinutes: "30",
  resetUrl: "https://app.example.com/reset-password?token=sample-token",
  groupName: "L2 Networking Team",
  triggerLabel: "SLA breach",
  priority: "P2",
  slaType: "resolution",
  slaDueTime: "2027-01-15T10:00:00.000Z",
  severity: "S2",
  slaPolicy: "Default SLA Policy",
  slaRemainingTime: "1h 30m",
  supportLevel: "Level 2",
  assignedEngineer: "Priya Nair",
  escalationReason: "Customer is blocked",
  ticketUrl: "https://app.example.com/admin/tickets/sample",
};

/** Falls back to a visibly-fake placeholder for any variable a template introduces later without a matching entry above, so a preview never silently renders blank. */
function sampleValueFor(variableName: string): string {
  return SAMPLE_VARIABLES[variableName] ?? `[${variableName}]`;
}

/**
 * PRD gap-fix (§31/§36 "Configurable templates") — admin preview support.
 * Renders arbitrary draft content (not necessarily saved yet — the admin
 * UI calls this with the in-progress edit-modal values) through the exact
 * same `renderFrom`/`wrapEmail` path a real send uses, substituting sample
 * data for every `{{variable}}` this event's default template declares.
 * This is what makes the preview trustworthy: it is not a separate,
 * hand-maintained rendering path that could drift from the real one, only a
 * different source of variable values.
 */
export function renderPreviewEmail(event: NotificationEvent, draft: RawTemplate): RenderedEmail {
  const variableNames = DEFAULT_TEMPLATES[event].variables;
  const sample = Object.fromEntries(variableNames.map((name) => [name, sampleValueFor(name)]));
  return renderFrom(draft, sample);
}

/**
 * Renders one of this app's email templates — an `email_templates` row for
 * this event if an admin has customized it, otherwise the hardcoded
 * default above. Every variable value is HTML-escaped before it reaches
 * the HTML body; callers pass raw values (a ticket summary, a comment
 * body, a person's name), escaping happens here, once, rather than at each
 * of `notification.service.ts`'s many call sites.
 *
 * Async since gap #5's fix — every call site (`auth.service.ts`,
 * `notification.service.ts`) now awaits this.
 */
export async function renderNotificationEmail(event: NotificationEvent, variables: Record<string, string>): Promise<RenderedEmail> {
  const override = await findOverride(event);
  return renderFrom(override ?? DEFAULT_TEMPLATES[event], variables);
}
