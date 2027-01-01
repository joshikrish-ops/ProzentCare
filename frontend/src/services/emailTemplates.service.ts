import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { EmailTemplateDto, EmailTemplatePreview, UpdateEmailTemplateInput } from "../types/emailTemplate";

/** PRD gap-fix (§31/§36 "Configurable templates") — `EMAIL_TEMPLATE_VIEW`/`EMAIL_TEMPLATE_UPDATE`-gated. */
export const emailTemplatesService = {
  async list() {
    const res = await api.get<ApiSuccess<EmailTemplateDto[]>>("/email-templates");
    return res.data.data;
  },
  async getByEvent(event: string) {
    const res = await api.get<ApiSuccess<EmailTemplateDto>>(`/email-templates/${event}`);
    return res.data.data;
  },
  async update(event: string, input: UpdateEmailTemplateInput) {
    const res = await api.put<ApiSuccess<EmailTemplateDto>>(`/email-templates/${event}`, input);
    return res.data.data;
  },
  async resetToDefault(event: string) {
    const res = await api.post<ApiSuccess<EmailTemplateDto>>(`/email-templates/${event}/reset`);
    return res.data.data;
  },
  /** Renders `input` (typically the edit modal's current, possibly-unsaved values) with sample data — no persistence. */
  async preview(event: string, input: UpdateEmailTemplateInput) {
    const res = await api.post<ApiSuccess<EmailTemplatePreview>>(`/email-templates/${event}/preview`, input);
    return res.data.data;
  },
};
