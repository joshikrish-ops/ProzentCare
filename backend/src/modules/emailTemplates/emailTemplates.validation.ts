import { z } from "zod";

/** PRD gap-fix (§31/§36 "Configurable templates"). Free-text bodies — the whole point is an admin editing raw `{{variable}}` text — so the only real validation is "not empty." */
export const updateEmailTemplateSchema = z.object({
  body: z.object({
    subject: z.string().min(1, "Subject is required"),
    bodyHtml: z.string().min(1, "HTML body is required"),
    bodyText: z.string().min(1, "Plain-text body is required"),
  }),
});
