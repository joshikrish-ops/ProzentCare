/** Mirrors backend/src/modules/emailTemplates/emailTemplates.types.ts's EmailTemplateDto. PRD gap-fix (§31/§36 "Configurable templates"). */
export interface EmailTemplateDto {
  event: string;
  label: string;
  subject: string;
  bodyHtml: string;
  bodyText: string;
  availableVariables: string[];
  isCustomized: boolean;
  updatedAt: string | null;
  updatedByName: string | null;
}

export interface UpdateEmailTemplateInput {
  subject: string;
  bodyHtml: string;
  bodyText: string;
}

/** A rendered email — sample data filled in for every `{{variable}}` — returned by the preview endpoint. Never persisted. */
export interface EmailTemplatePreview {
  subject: string;
  html: string;
  text: string;
}
