import { AppError } from "../../utils/AppError";
import { NOTIFICATION_EVENTS, NotificationEvent } from "../notifications/notifications.types";
import { getDefaultTemplate, listDefaultTemplates, renderPreviewEmail, RenderedEmail } from "../notifications/notifications.templates";
import { emailTemplatesRepository } from "./emailTemplates.repository";
import { EmailTemplateDto, UpdateEmailTemplateInput } from "./emailTemplates.types";
import { EmailTemplate } from "../../entities/master/EmailTemplate";

/** Every URL `:event` param is user-supplied text, not yet known to be one of the compile-time-checked `NOTIFICATION_EVENTS` values — this is the one place that gets validated, the same "narrow an external string to the constant type, once" job `referenceData.ts`'s `uniqueField` check and `tickets.service.ts`'s reference lookups already do for their own inputs. */
function assertValidEvent(event: string): asserts event is NotificationEvent {
  if (!Object.values(NOTIFICATION_EVENTS).includes(event as NotificationEvent)) {
    throw AppError.badRequest("INVALID_EMAIL_TEMPLATE_EVENT", `"${event}" is not a recognized notification event`);
  }
}

function toDto(event: NotificationEvent, override: EmailTemplate | null): EmailTemplateDto {
  const def = getDefaultTemplate(event);
  return {
    event,
    label: def.label,
    subject: override?.subject ?? def.subject,
    bodyHtml: override?.bodyHtml ?? def.bodyHtml,
    bodyText: override?.bodyText ?? def.bodyText,
    availableVariables: def.variables,
    isCustomized: override !== null,
    updatedAt: override?.updatedAt?.toISOString() ?? null,
    updatedByName: override?.updatedByName ?? null,
  };
}

export const emailTemplatesService = {
  /** PRD gap-fix (§31/§36) — every event this app sends, merged with its `email_templates` override where one exists. */
  async list(): Promise<EmailTemplateDto[]> {
    const overrides = await emailTemplatesRepository.findAll();
    const overrideByEvent = new Map(overrides.map((o) => [o.event, o]));
    return listDefaultTemplates().map(({ event }) => toDto(event, overrideByEvent.get(event) ?? null));
  },

  async getByEvent(event: string): Promise<EmailTemplateDto> {
    assertValidEvent(event);
    const override = await emailTemplatesRepository.findByEvent(event);
    return toDto(event, override ?? null);
  },

  async update(event: string, input: UpdateEmailTemplateInput, updatedByName: string): Promise<EmailTemplateDto> {
    assertValidEvent(event);
    const saved = await emailTemplatesRepository.upsert(event, { ...input, updatedByName });
    return toDto(event, saved);
  },

  /** Reverts to the hardcoded default by deleting the override row — no separate "isDefault" flag to keep in sync (see `EmailTemplate.ts`'s doc comment). */
  async resetToDefault(event: string): Promise<EmailTemplateDto> {
    assertValidEvent(event);
    await emailTemplatesRepository.deleteByEvent(event);
    return toDto(event, null);
  },

  /**
   * Renders arbitrary draft content — typically the admin's unsaved edits,
   * so "what would this look like" is answerable before committing them,
   * not just after. Never persists anything; `input` is substituted with
   * sample data and rendered through the same path a real send uses (see
   * `renderPreviewEmail`'s doc comment).
   */
  preview(event: string, input: UpdateEmailTemplateInput): RenderedEmail {
    assertValidEvent(event);
    return renderPreviewEmail(event, input);
  },
};
