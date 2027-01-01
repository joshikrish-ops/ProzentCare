import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, Pencil, RotateCcw } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { ConfirmDeleteModal } from "../../components/ui/ConfirmDeleteModal";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { usePermission } from "../../store/auth.store";
import { emailTemplatesService } from "../../services/emailTemplates.service";
import { getApiErrorMessage } from "../../services/api";
import type { EmailTemplateDto, EmailTemplatePreview, UpdateEmailTemplateInput } from "../../types/emailTemplate";

const editSchema = z.object({
  subject: z.string().min(1, "Required"),
  bodyHtml: z.string().min(1, "Required"),
  bodyText: z.string().min(1, "Required"),
});
type EditForm = z.infer<typeof editSchema>;

const textareaClass =
  "w-full rounded-md border border-dark-300 bg-white px-3 py-2 text-sm font-mono shadow-sm focus:outline-none focus:ring-2 focus:ring-brand-500 focus:border-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

/**
 * PRD gap-fix (§31 "Configurable templates", §36's `email_templates`
 * entity) — see `claude/ProzentCare_PRD_Gap_Analysis.md` gap #5. One flat
 * table of every notification event this app sends; editing is a modal
 * with the same `{{variable}}` syntax the backend substitutes at send
 * time (`notifications.templates.ts`), so a customization is plain text,
 * never a code change. `EMAIL_TEMPLATE_VIEW` gates seeing this page at all
 * (route-level); `EMAIL_TEMPLATE_UPDATE` gates the Edit/Reset actions here.
 */
export function EmailTemplatesPage() {
  const toast = useToast();
  const canUpdate = usePermission("EMAIL_TEMPLATE_UPDATE");

  const [templates, setTemplates] = useState<EmailTemplateDto[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EmailTemplateDto | null>(null);
  const [resetting, setResetting] = useState<EmailTemplateDto | null>(null);
  const [resetLoading, setResetLoading] = useState(false);

  // Preview — renders any draft (saved content from the table, or the edit modal's
  // unsaved values) with sample data via the backend, so "what will this look like
  // when sent" never needs a separate, hand-maintained rendering path on this side.
  const [previewLabel, setPreviewLabel] = useState<string | null>(null);
  const [previewData, setPreviewData] = useState<EmailTemplatePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<EditForm>({ resolver: zodResolver(editSchema) });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    emailTemplatesService
      .list()
      .then((data) => {
        if (!cancelled) setTemplates(data);
      })
      .catch((err) => {
        if (!cancelled) toast.show("error", getApiErrorMessage(err, "Failed to load email templates"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openEdit = (t: EmailTemplateDto) => {
    setEditing(t);
    reset({ subject: t.subject, bodyHtml: t.bodyHtml, bodyText: t.bodyText });
  };

  const runPreview = async (label: string, event: string, draft: UpdateEmailTemplateInput) => {
    setPreviewLabel(label);
    setPreviewData(null);
    setPreviewLoading(true);
    try {
      setPreviewData(await emailTemplatesService.preview(event, draft));
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to render preview"));
      setPreviewLabel(null);
    } finally {
      setPreviewLoading(false);
    }
  };

  /** Row action — previews the template's current saved (or default) content. */
  const openPreview = (t: EmailTemplateDto) => runPreview(t.label, t.event, t);

  /** Edit-modal action — previews whatever is currently typed, saved or not. */
  const previewDraft = () => {
    if (!editing) return;
    runPreview(editing.label, editing.event, getValues());
  };

  const onSave = async (values: EditForm) => {
    if (!editing) return;
    try {
      const updated = await emailTemplatesService.update(editing.event, values);
      setTemplates((prev) => prev?.map((t) => (t.event === updated.event ? updated : t)) ?? null);
      toast.show("success", "Template updated.");
      setEditing(null);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update the template"));
    }
  };

  const onConfirmReset = async () => {
    if (!resetting) return;
    setResetLoading(true);
    try {
      const reverted = await emailTemplatesService.resetToDefault(resetting.event);
      setTemplates((prev) => prev?.map((t) => (t.event === reverted.event ? reverted : t)) ?? null);
      toast.show("success", "Template reverted to default.");
      setResetting(null);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to reset the template"));
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <AppLayout title="Email Templates" subtitle="Customize the wording of every notification email this app sends">
      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
              <tr>
                <th className="px-4 py-3 font-medium">Event</th>
                <th className="px-4 py-3 font-medium">Subject</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Last updated</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
              {loading ? (
                <SkeletonTableRows rows={6} columns={5} />
              ) : templates && templates.length > 0 ? (
                templates.map((t) => (
                  <tr key={t.event}>
                    <td className="px-4 py-3 font-medium text-dark-900 dark:text-dark-50">{t.label}</td>
                    <td className="max-w-xs truncate px-4 py-3 text-dark-600 dark:text-dark-300" title={t.subject}>
                      {t.subject}
                    </td>
                    <td className="px-4 py-3">
                      {t.isCustomized ? (
                        <span className="rounded-full bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                          Customized
                        </span>
                      ) : (
                        <span className="rounded-full bg-dark-100 px-2 py-0.5 text-xs font-medium text-dark-600 dark:bg-dark-800 dark:text-dark-300">
                          Default
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-dark-500 dark:text-dark-400">
                      {t.updatedAt ? (
                        <>
                          {new Date(t.updatedAt).toLocaleString()}
                          {t.updatedByName && <div className="text-xs">by {t.updatedByName}</div>}
                        </>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => openPreview(t)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title="Preview — see how this email looks when sent"
                          aria-label="Preview"
                        >
                          <Eye className="size-4" />
                        </button>
                        <button
                          onClick={() => openEdit(t)}
                          disabled={!canUpdate}
                          className="text-dark-400 hover:text-brand-600 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:text-brand-400"
                          title={canUpdate ? "Edit" : "You do not have permission to edit email templates"}
                          aria-label="Edit"
                        >
                          <Pencil className="size-4" />
                        </button>
                        {t.isCustomized && (
                          <button
                            onClick={() => setResetting(t)}
                            disabled={!canUpdate}
                            className="text-dark-400 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:text-red-400"
                            title={canUpdate ? "Reset to default" : "You do not have permission to reset email templates"}
                            aria-label="Reset to default"
                          >
                            <RotateCcw className="size-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-dark-500 dark:text-dark-400">
                    No templates found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit template — {editing.label}</h2>
            <p className="mt-1 text-sm text-dark-500 dark:text-dark-400">
              Available variables:{" "}
              {editing.availableVariables.map((v) => (
                <code key={v} className="mr-1 rounded bg-dark-100 px-1 py-0.5 text-xs dark:bg-dark-700">{`{{${v}}}`}</code>
              ))}
            </p>
            <form onSubmit={handleSubmit(onSave)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Subject" error={errors.subject?.message} {...register("subject")} />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">HTML body</label>
                <textarea rows={8} className={textareaClass} {...register("bodyHtml")} />
                {errors.bodyHtml && <p className="text-sm text-red-600 dark:text-red-400">{errors.bodyHtml.message}</p>}
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Plain-text body</label>
                <textarea rows={6} className={textareaClass} {...register("bodyText")} />
                {errors.bodyText && <p className="text-sm text-red-600 dark:text-red-400">{errors.bodyText.message}</p>}
              </div>
              <div className="mt-2 flex justify-end gap-2">
                <Button variant="secondary" onClick={previewDraft}>
                  <Eye className="size-4" /> Preview
                </Button>
                <Button variant="secondary" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={isSubmitting}>
                  Save changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(resetting)}
        title="Reset to default?"
        description={`"${resetting?.label}" will revert to ProzentServe's built-in wording. This can't be undone, though you can always customize it again afterward.`}
        confirmLabel="Reset"
        loading={resetLoading}
        onConfirm={onConfirmReset}
        onCancel={() => setResetting(null)}
      />

      {previewLabel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Preview — {previewLabel}</h2>
                <p className="mt-1 text-sm text-dark-500 dark:text-dark-400">
                  Rendered with sample data in place of every <code className="rounded bg-dark-100 px-1 py-0.5 text-xs dark:bg-dark-700">{"{{variable}}"}</code> — for
                  illustration only, not a real notification.
                </p>
              </div>
              <button
                onClick={() => setPreviewLabel(null)}
                className="shrink-0 text-dark-400 hover:text-dark-600 dark:hover:text-dark-200"
                aria-label="Close preview"
              >
                ✕
              </button>
            </div>

            {previewLoading && <p className="mt-6 text-center text-sm text-dark-500 dark:text-dark-400">Rendering…</p>}

            {!previewLoading && previewData && (
              <div className="mt-4 flex flex-col gap-4">
                <div className="flex flex-col gap-1 text-sm">
                  <span className="text-dark-500 dark:text-dark-400">
                    <span className="font-medium text-dark-700 dark:text-dark-200">Subject:</span> {previewData.subject}
                  </span>
                </div>

                <div className="overflow-hidden rounded-md border border-dark-200 dark:border-dark-700">
                  <iframe
                    title="Email preview"
                    srcDoc={previewData.html}
                    sandbox=""
                    className="h-96 w-full bg-white"
                  />
                </div>

                <details className="rounded-md border border-dark-200 dark:border-dark-700">
                  <summary className="cursor-pointer px-3 py-2 text-sm font-medium text-dark-700 dark:text-dark-200">Plain-text version</summary>
                  <pre className="whitespace-pre-wrap px-3 pb-3 text-sm text-dark-600 dark:text-dark-300">{previewData.text}</pre>
                </details>
              </div>
            )}

            <div className="mt-6 flex justify-end">
              <Button variant="secondary" onClick={() => setPreviewLabel(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
