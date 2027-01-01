import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useNavigate } from "react-router-dom";
import { CreateExtras, useCreateExtras } from "../../components/phase3/CreateExtras";
import { p3, type Json } from "../../services/phase3.service";
import { Paperclip, Upload, X } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { contextFieldsShape } from "../../components/tickets/contextFields";
import { ContextFieldInputs } from "../../components/tickets/TicketExtras";
import { useToast } from "../../components/ui/Toast";
import { supportTicketsService } from "../../services/supportTickets.service";
import { customersService } from "../../services/customers.service";
import { getApiErrorMessage } from "../../services/api";
import type { TicketModuleOption } from "../../types/ticket";
import type { SupportTicketFormOptionsDto } from "../../types/supportTicket";
import type { CustomerDto } from "../../types/customer";

/** Same PRD §23 attachment whitelist/size cap as the portal's CreateTicketPage.tsx — kept as its own copy rather than a shared import, matching this codebase's established per-module duplication convention for small, unlikely-to-drift constants. */
const ALLOWED_EXTENSIONS = ["pdf", "doc", "docx", "xls", "xlsx", "csv", "txt", "png", "jpg", "jpeg", "zip", "log"];
const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_ATTACHMENTS = 10;

function extensionOf(fileName: string): string {
  const idx = fileName.lastIndexOf(".");
  return idx === -1 ? "" : fileName.slice(idx + 1).toLowerCase();
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const schema = z.object({
  customerId: z.string().min(1, "Customer is required"),
  applicationId: z.string().min(1, "Application is required"),
  moduleId: z.string().optional(),
  ticketTypeId: z.string().min(1, "Ticket type is required"),
  categoryId: z.string().optional(),
  summary: z.string().min(1, "Summary is required").max(255),
  description: z.string().min(1, "Description is required"),
  priorityId: z.string().optional(),
  severityId: z.string().min(1, "Severity is required"),
  expectedResult: z.string().optional(),
  actualResult: z.string().optional(),
  stepsToReproduce: z.string().optional(),
  applicationVersion: z.string().optional(),
  environment: z.string().optional(),
  browser: z.string().optional(),
  operatingSystem: z.string().optional(),
  device: z.string().optional(),
  businessImpact: z.string().optional(),
  usersAffected: z
    .string()
    .optional()
    .refine((v) => !v || /^\d+$/.test(v), "Must be a whole number"),
  customerReference: z.string().optional(),
  tags: z.string().optional(),
  ...contextFieldsShape,
});
type FormValues = z.infer<typeof schema>;

const loadForm = (q: Json) => p3.get<Json>("/ticket-forms/resolve", { ...q, context: "CREATE" });

/**
 * Round-3 gap-fix (finding #3, Sprint 18) — PRD §4 grants Support
 * Manager/Support Engineer ✓ for "Create Ticket," but no vendor-side page
 * ever existed; ticket creation was customer-portal-only. Mirrors the
 * portal's own `CreateTicketPage.tsx` (same PRD §24.3 sections, same
 * drag-and-drop attachment picker) with one addition — a Customer picker at
 * the top, since a vendor user isn't already scoped to one tenant the way a
 * portal caller is — and posts to the new `POST /support/tickets/:customerId`
 * route instead.
 */
export function CreateTicketPage() {
  const navigate = useNavigate();
  const toast = useToast();

  const [customers, setCustomers] = useState<CustomerDto[]>([]);
  const [options, setOptions] = useState<SupportTicketFormOptionsDto | null>(null);
  const [loadingOptions, setLoadingOptions] = useState(true);
  const [modules, setModules] = useState<TicketModuleOption[]>([]);
  const [files, setFiles] = useState<File[]>([]);
  const [dragActive, setDragActive] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  const applicationId = watch("applicationId");
  const extras = useCreateExtras(watch("customerId") ? loadForm : null, { customerId: watch("customerId"), applicationId, ticketTypeId: watch("ticketTypeId"), categoryId: watch("categoryId") });

  useEffect(() => {
    (async () => {
      setLoadingOptions(true);
      try {
        const [customersRes, optionsRes] = await Promise.all([
          customersService.list({ page: 1, pageSize: 100, sortBy: "name", sortDir: "ASC" }),
          supportTicketsService.getFormOptions(),
        ]);
        setCustomers(customersRes.items);
        setOptions(optionsRes);
      } catch (err) {
        toast.show("error", getApiErrorMessage(err, "Failed to load the ticket form"));
      } finally {
        setLoadingOptions(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!applicationId) {
      setModules([]);
      return;
    }
    setValue("moduleId", "");
    (async () => {
      try {
        const data = await supportTicketsService.getModulesForApplication(applicationId);
        setModules(data);
      } catch {
        setModules([]);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applicationId]);

  const visibleCategories = (options?.categories ?? []).filter((c) => !c.applicationId || c.applicationId === applicationId);

  const addFiles = (list: FileList | File[]) => {
    const incoming = Array.from(list);
    const accepted: File[] = [];
    const rejected: string[] = [];

    for (const file of incoming) {
      const ext = extensionOf(file.name);
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        rejected.push(`${file.name} (unsupported file type)`);
        continue;
      }
      if (file.size > MAX_ATTACHMENT_SIZE_BYTES) {
        rejected.push(`${file.name} (larger than ${formatSize(MAX_ATTACHMENT_SIZE_BYTES)})`);
        continue;
      }
      accepted.push(file);
    }

    setFiles((prev) => {
      const combined = [...prev, ...accepted];
      if (combined.length > MAX_ATTACHMENTS) {
        toast.show("error", `Only the first ${MAX_ATTACHMENTS} files were kept — a ticket can have at most ${MAX_ATTACHMENTS} attachments.`);
        return combined.slice(0, MAX_ATTACHMENTS);
      }
      return combined;
    });

    if (rejected.length > 0) {
      toast.show("error", `Some files weren't added: ${rejected.join(", ")}`);
    }
  };

  const removeFile = (index: number) => setFiles((prev) => prev.filter((_, i) => i !== index));

  const onSubmit = async (values: FormValues) => {
    const { customerId, ...rest } = values;
    if (!extras.state.matrix && !rest.priorityId) {
      setError("priorityId", { message: "Priority is required" });
      return;
    }
    try {
      const ticket = await supportTicketsService.create(
        customerId,
        {
          ...rest,
          usersAffected: rest.usersAffected ? Number(rest.usersAffected) : undefined,
          ...extras.payload(values),
        },
        files,
      );
      toast.show("success", `Ticket ${ticket.ticketNumber} was created`);
      navigate(`/admin/tickets/${customerId}/${ticket.id}`, { replace: true });
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create the ticket"));
    }
  };

  if (loadingOptions) {
    return (
      <AppLayout title="Create Ticket">
        <p className="text-sm text-dark-500 dark:text-dark-400">Loading form…</p>
      </AppLayout>
    );
  }

  return (
    <AppLayout title="Create Ticket" subtitle="Report a defect or service issue on behalf of a customer">
      <form onSubmit={handleSubmit(onSubmit)} className="mx-auto flex max-w-3xl flex-col gap-8" noValidate>
        {/* Customer */}
        <section className="flex flex-col gap-4 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Customer</h2>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Customer</label>
            <select
              {...register("customerId")}
              className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
            >
              <option value="">Select a customer</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {errors.customerId && <p className="text-sm text-red-600 dark:text-red-400">{errors.customerId.message}</p>}
          </div>
        </section>

        {/* Application / Module */}
        <section className="flex flex-col gap-4 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Application</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Application</label>
              <select
                {...register("applicationId")}
                className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
              >
                <option value="">Select an application</option>
                {options?.applications.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
              {errors.applicationId && <p className="text-sm text-red-600 dark:text-red-400">{errors.applicationId.message}</p>}
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Module</label>
              <select
                {...register("moduleId")}
                disabled={!applicationId || modules.length === 0}
                className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm disabled:opacity-50 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
              >
                <option value="">{applicationId ? "Select a module (optional)" : "Select an application first"}</option>
                {modules.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Ticket Info */}
        <section className="flex flex-col gap-4 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Ticket Info</h2>
          <div className="grid grid-cols-2 gap-4">
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Ticket type</label>
              <select
                {...register("ticketTypeId")}
                className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
              >
                <option value="">Select a type</option>
                {options?.ticketTypes.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
              {errors.ticketTypeId && <p className="text-sm text-red-600 dark:text-red-400">{errors.ticketTypeId.message}</p>}
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Category</label>
              <select
                {...register("categoryId")}
                className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
              >
                <option value="">Select a category (optional)</option>
                {visibleCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Priority</label>
              <select
                {...register("priorityId")}
                className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
              >
                <option value="">Select a priority</option>
                {options?.priorities.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              {errors.priorityId && <p className="text-sm text-red-600 dark:text-red-400">{errors.priorityId.message}</p>}
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Severity</label>
              <select
                {...register("severityId")}
                className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
              >
                <option value="">Select a severity</option>
                {options?.severities.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {errors.severityId && <p className="text-sm text-red-600 dark:text-red-400">{errors.severityId.message}</p>}
            </div>
          </div>
          <FormField label="Summary" error={errors.summary?.message} {...register("summary")} />
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Description</label>
            <textarea
              rows={4}
              {...register("description")}
              className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
            />
            {errors.description && <p className="text-sm text-red-600 dark:text-red-400">{errors.description.message}</p>}
          </div>
        </section>

        <CreateExtras extras={extras} facts={watch()} allowOverride={true} />

        {/* Defect Info */}
        <section className="flex flex-col gap-4 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Defect Info</h2>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Expected result</label>
            <textarea
              rows={2}
              {...register("expectedResult")}
              className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Actual result</label>
            <textarea
              rows={2}
              {...register("actualResult")}
              className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
            />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Steps to reproduce</label>
            <textarea
              rows={3}
              {...register("stepsToReproduce")}
              className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
            />
          </div>
        </section>

        {/* Environment */}
        <section className="flex flex-col gap-4 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Environment</h2>
          <div className="grid grid-cols-2 gap-4">
            <FormField label="Application version" {...register("applicationVersion")} />
            <FormField label="Environment" hint="e.g. Production, Staging" {...register("environment")} />
            <FormField label="Browser" {...register("browser")} />
            <FormField label="Operating system" {...register("operatingSystem")} />
            <FormField label="Device" {...register("device")} />
          </div>
          <ContextFieldInputs register={register} />
        </section>

        {/* Business Impact */}
        <section className="flex flex-col gap-4 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Business Impact</h2>
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Business impact</label>
            <textarea
              rows={2}
              {...register("businessImpact")}
              className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField
              label="Users affected"
              inputMode="numeric"
              error={errors.usersAffected?.message}
              {...register("usersAffected")}
            />
            <FormField label="Customer reference" hint="The customer's own ticket/case number, if they track one" {...register("customerReference")} />
          </div>
          <FormField label="Tags" hint="Comma-separated" {...register("tags")} />
        </section>

        {/* Attachments */}
        <section className="flex flex-col gap-4 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Attachments</h2>
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              if (e.dataTransfer.files.length > 0) addFiles(e.dataTransfer.files);
            }}
            className={`flex cursor-pointer flex-col items-center gap-2 rounded-md border-2 border-dashed px-4 py-8 text-center text-sm transition-colors ${
              dragActive ? "border-brand-500 bg-brand-50 dark:bg-brand-950" : "border-dark-300 text-dark-500 dark:border-dark-600 dark:text-dark-400"
            }`}
          >
            <Upload className="size-6" aria-hidden />
            <span>
              Drag files here, or <span className="font-medium text-brand-600 dark:text-brand-400">browse</span>
            </span>
            <span className="text-xs text-dark-400">
              {ALLOWED_EXTENSIONS.join(", ")} — up to {formatSize(MAX_ATTACHMENT_SIZE_BYTES)} each, {MAX_ATTACHMENTS} files max
            </span>
            <input
              type="file"
              multiple
              className="hidden"
              accept={ALLOWED_EXTENSIONS.map((e) => `.${e}`).join(",")}
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </label>

          {files.length > 0 && (
            <ul className="flex flex-col gap-2">
              {files.map((file, i) => (
                <li
                  key={`${file.name}-${i}`}
                  className="flex items-center justify-between gap-2 rounded-md border border-dark-200 px-3 py-2 text-sm dark:border-dark-700"
                >
                  <span className="flex min-w-0 items-center gap-2 text-dark-700 dark:text-dark-200">
                    <Paperclip className="size-4 shrink-0" aria-hidden />
                    <span className="truncate">{file.name}</span>
                    <span className="shrink-0 text-xs text-dark-400">{formatSize(file.size)}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => removeFile(i)}
                    className="shrink-0 text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                    aria-label={`Remove ${file.name}`}
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => navigate("/admin/tickets")}>
            Cancel
          </Button>
          <Button type="submit" loading={isSubmitting}>
            Submit ticket
          </Button>
        </div>
      </form>
    </AppLayout>
  );
}
