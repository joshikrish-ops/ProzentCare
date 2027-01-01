import { NotificationEvent } from "../notifications/notifications.types";

/**
 * PRD gap-fix (§31/§36 "Configurable templates") — see
 * `claude/ProzentCare_PRD_Gap_Analysis.md` gap #5.
 */
export interface EmailTemplateDto {
  event: NotificationEvent;
  /** A short, human label for the admin UI — e.g. "Ticket Created" — derived from the event constant, never stored. */
  label: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  /** Which `{{variable}}` names this event's default template actually uses, so the admin UI can show them as a reference without guessing. */
  availableVariables: string[];
  /** True when a `email_templates` row exists for this event (an admin has customized it) — false means the response is the hardcoded default. */
  isCustomized: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface UpdateEmailTemplateInput {
  subject: string;
  bodyHtml: string;
  bodyText: string;
}
