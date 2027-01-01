import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { FormField } from "../../../components/ui/FormField";
import { Pagination } from "../../../components/ui/Pagination";
import { ConfirmDeleteModal } from "../../../components/ui/ConfirmDeleteModal";
import { SkeletonTableRows } from "../../../components/ui/Skeleton";
import { useToast } from "../../../components/ui/Toast";
import { getApiErrorMessage } from "../../../services/api";
import { escalationRulesService } from "../../../services/escalationRules.service";
import { supportGroupsService } from "../../../services/supportGroups.service";
import { supportLevelsService } from "../../../services/supportLevels.service";
import { slaPoliciesService } from "../../../services/slaPolicies.service";
import { usePermission } from "../../../store/auth.store";
import type { PaginatedResult } from "../../../types/user";
import type { LeveledReferenceDto } from "../../../types/config";
import type { SupportGroupDto } from "../../../types/supportGroup";
import type { SlaPolicyOptionDto } from "../../../types/slaPolicy";
import type { EscalationRuleDto, EscalationTriggerType } from "../../../types/escalationRule";
import { EMPTY_SCOPE_OPTIONS, SCOPE_FIELDS, loadScopeOptions, type ScopeOptions } from "../../../services/scopeOptions";

const DEFAULT_PAGE_SIZE = 10;

const TRIGGER_TYPES: { value: EscalationTriggerType; label: string }[] = [
  { value: "SLA_WARNING", label: "SLA warning" },
  { value: "SLA_BREACH", label: "SLA breach" },
  { value: "BREACH_DURATION", label: "Breached for a duration" },
  { value: "MANUAL", label: "Manual only" },
];

/** `MANUAL` is excluded — every automatic evaluator (`escalationRuleResolver.ts`) only ever resolves the other three; a "MANUAL" rule would never fire on its own and would only confuse this dropdown's intent. */
const AUTOMATIC_TRIGGER_TYPES = TRIGGER_TYPES.filter((t) => t.value !== "MANUAL");

const ruleFormSchema = z
  .object({
    name: z.string().min(1, "Required").max(150),
    description: z.string().max(500).optional(),
    slaPolicyId: z.string().optional(),
    triggerType: z.enum(["SLA_WARNING", "SLA_BREACH", "BREACH_DURATION", "MANUAL"]),
    breachDurationMinutes: z.string().optional(),
    fromSupportLevelId: z.string().optional(),
    targetSupportGroupId: z.string().min(1, "Required"),
    notifyEmails: z.string().max(1000).optional(),
    customerId: z.string().optional(),
    applicationId: z.string().optional(),
    priorityId: z.string().optional(),
    severityId: z.string().optional(),
  })
  .refine((v) => v.triggerType !== "BREACH_DURATION" || (v.breachDurationMinutes && Number(v.breachDurationMinutes) > 0), {
    message: "Required for a breach-duration rule",
    path: ["breachDurationMinutes"],
  });
type RuleForm = z.infer<typeof ruleFormSchema>;

/**
 * Sprint 25 (Automatic Escalation) — the Escalation Rule admin UI the
 * development plan's Sprint 25 line calls for (CRUD itself shipped in
 * Sprint 19; this is its first screen). Follows `SupportGroupsPanel.tsx`'s
 * exact list/create/edit/delete template — no "manage members"-style
 * sub-resource modal here, since a rule has no nested collection of its
 * own.
 */
export function EscalationRulesPanel() {
  const toast = useToast();
  const canCreate = usePermission("ESCALATION_CREATE");
  const canUpdate = usePermission("ESCALATION_UPDATE");
  const canDelete = usePermission("ESCALATION_DELETE");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<PaginatedResult<EscalationRuleDto> | null>(null);
  const [loading, setLoading] = useState(true);

  const [levels, setLevels] = useState<LeveledReferenceDto[]>([]);
  const [groups, setGroups] = useState<SupportGroupDto[]>([]);
  const [policies, setPolicies] = useState<SlaPolicyOptionDto[]>([]);

  const [scope, setScope] = useState<ScopeOptions>(EMPTY_SCOPE_OPTIONS);

  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<EscalationRuleDto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EscalationRuleDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await escalationRulesService.list({ page, pageSize, sortBy: "name", sortDir: "ASC", search: search || undefined });
      setResult(data);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load escalation rules"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, search]);

  useEffect(() => {
    supportLevelsService
      .list({ page: 1, pageSize: 100, sortBy: "level", sortDir: "ASC" })
      .then((res) => setLevels(res.items.filter((l) => l.status === "active")))
      .catch(() => setLevels([]));
    supportGroupsService
      .list({ page: 1, pageSize: 100, sortBy: "name", sortDir: "ASC" })
      .then((res) => setGroups(res.items.filter((g) => g.status === "active")))
      .catch(() => setGroups([]));
    slaPoliciesService.listActive().then(setPolicies).catch(() => setPolicies([]));
    loadScopeOptions().then(setScope).catch(() => undefined);
  }, []);

  const handlePageSizeChange = (size: number) => {
    setPage(1);
    setPageSize(size);
  };

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RuleForm>({ resolver: zodResolver(ruleFormSchema), defaultValues: { triggerType: "SLA_BREACH" } });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    watch: watchEdit,
    formState: { errors: editErrors, isSubmitting: isEditSubmitting },
  } = useForm<RuleForm>({ resolver: zodResolver(ruleFormSchema) });

  const toPayload = (values: RuleForm) => ({
    name: values.name,
    description: values.description || undefined,
    slaPolicyId: values.slaPolicyId || undefined,
    triggerType: values.triggerType,
    breachDurationMinutes: values.triggerType === "BREACH_DURATION" ? Number(values.breachDurationMinutes) : undefined,
    fromSupportLevelId: values.fromSupportLevelId || undefined,
    targetSupportGroupId: values.targetSupportGroupId,
    notifyEmails: values.notifyEmails || undefined,
    customerId: values.customerId || undefined,
    applicationId: values.applicationId || undefined,
    priorityId: values.priorityId || undefined,
    severityId: values.severityId || undefined,
  });

  const onCreate = async (values: RuleForm) => {
    try {
      await escalationRulesService.create(toPayload(values));
      toast.show("success", `${values.name} was created`);
      setShowCreate(false);
      reset({ triggerType: "SLA_BREACH" });
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create escalation rule"));
    }
  };

  const openEdit = (rule: EscalationRuleDto) => {
    setEditing(rule);
    resetEdit({
      name: rule.name,
      description: rule.description ?? "",
      slaPolicyId: rule.slaPolicyId ?? "",
      triggerType: rule.triggerType,
      breachDurationMinutes: rule.breachDurationMinutes != null ? String(rule.breachDurationMinutes) : "",
      fromSupportLevelId: rule.fromSupportLevelId ?? "",
      targetSupportGroupId: rule.targetSupportGroupId,
      notifyEmails: rule.notifyEmails ?? "",
      customerId: rule.customerId ?? "",
      applicationId: rule.applicationId ?? "",
      priorityId: rule.priorityId ?? "",
      severityId: rule.severityId ?? "",
    });
  };

  const onEdit = async (values: RuleForm) => {
    if (!editing) return;
    try {
      await escalationRulesService.update(editing.id, {
        ...toPayload(values),
        slaPolicyId: values.slaPolicyId || null,
        breachDurationMinutes: values.triggerType === "BREACH_DURATION" ? Number(values.breachDurationMinutes) : null,
        fromSupportLevelId: values.fromSupportLevelId || null,
        notifyEmails: values.notifyEmails || null,
        customerId: values.customerId || null,
        applicationId: values.applicationId || null,
        priorityId: values.priorityId || null,
        severityId: values.severityId || null,
      });
      toast.show("success", `${values.name} was updated`);
      setEditing(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update escalation rule"));
    }
  };

  const toggleActive = async (rule: EscalationRuleDto) => {
    try {
      await escalationRulesService.update(rule.id, { isActive: !rule.isActive });
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update escalation rule"));
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await escalationRulesService.remove(pendingDelete.id);
      toast.show("success", `${pendingDelete.name} was deleted`);
      setPendingDelete(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete escalation rule"));
    } finally {
      setDeleting(false);
    }
  };

  const triggerType = watch("triggerType");
  const editTriggerType = watchEdit("triggerType");

  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-2">
        <div className="relative w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-dark-400" />
          <input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by name"
            className="w-full rounded-md border border-dark-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
          />
        </div>
        {canCreate && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="size-4" /> New rule
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Trigger</th>
              <th className="px-4 py-3 font-medium">Scope</th>
              <th className="px-4 py-3 font-medium">Target group</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={6} />
            ) : result && result.items.length > 0 ? (
              result.items.map((rule) => (
                <tr key={rule.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">{rule.name}</td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">
                    {TRIGGER_TYPES.find((t) => t.value === rule.triggerType)?.label ?? rule.triggerType}
                    {rule.triggerType === "BREACH_DURATION" && rule.breachDurationMinutes != null && (
                      <span className="text-dark-400"> ({rule.breachDurationMinutes}m)</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">
                    {rule.slaPolicyName ?? "Any policy"}
                    {rule.fromSupportLevelName ? ` · from ${rule.fromSupportLevelName}` : ""}
                    {SCOPE_FIELDS.map((f) => {
                      const name = scope[f.options].find((o) => o.id === rule[f.key])?.name;
                      return name ? ` · ${name}` : "";
                    })}
                  </td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{rule.targetSupportGroupName}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        rule.isActive
                          ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                          : "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300"
                      }`}
                    >
                      {rule.isActive ? "active" : "inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      {canUpdate && (
                        <button
                          onClick={() => openEdit(rule)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={`Edit ${rule.name}`}
                          aria-label={`Edit ${rule.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                      )}
                      {canUpdate && (
                        <button
                          onClick={() => void toggleActive(rule)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={rule.isActive ? `Deactivate ${rule.name}` : `Activate ${rule.name}`}
                          aria-label={rule.isActive ? `Deactivate ${rule.name}` : `Activate ${rule.name}`}
                        >
                          <Power className="size-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => setPendingDelete(rule)}
                          className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                          title={`Delete ${rule.name}`}
                          aria-label={`Delete ${rule.name}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-dark-500 dark:text-dark-400">
                  No escalation rules found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {result && result.total > 0 && (
          <Pagination
            page={result.page}
            pageSize={pageSize}
            total={result.total}
            totalPages={result.totalPages}
            onPageChange={setPage}
            onPageSizeChange={handlePageSizeChange}
          />
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">New escalation rule</h2>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex max-h-[70vh] flex-col gap-4 overflow-y-auto pr-1" noValidate>
              <FormField label="Name" error={errors.name?.message} {...register("name")} />
              <FormField label="Description" error={errors.description?.message} {...register("description")} />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Trigger</label>
                <select
                  {...register("triggerType")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  {AUTOMATIC_TRIGGER_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              {triggerType === "BREACH_DURATION" && (
                <FormField
                  label="Minutes after breach"
                  type="number"
                  error={errors.breachDurationMinutes?.message}
                  {...register("breachDurationMinutes")}
                />
              )}
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">SLA policy (optional — blank matches any)</label>
                <select
                  {...register("slaPolicyId")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  <option value="">Any SLA policy</option>
                  {policies.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">From support level (optional — blank matches any)</label>
                <select
                  {...register("fromSupportLevelId")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  <option value="">Any level</option>
                  {levels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Target support group</label>
                <select
                  {...register("targetSupportGroupId")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  <option value="">Select a group…</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.supportLevelCode})
                    </option>
                  ))}
                </select>
                {errors.targetSupportGroupId && <p className="text-sm text-red-600 dark:text-red-400">{errors.targetSupportGroupId.message}</p>}
              </div>
              {SCOPE_FIELDS.map((f) => (
                <div key={f.key} className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-dark-700 dark:text-dark-200">{f.label} (optional — blank matches any)</label>
                  <select
                    {...register(f.key)}
                    className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                  >
                    <option value="">Any</option>
                    {scope[f.options].map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
              <FormField
                label="Extra notification emails (comma-separated, optional)"
                error={errors.notifyEmails?.message}
                {...register("notifyEmails")}
              />
              <div className="mt-2 flex justify-end gap-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowCreate(false);
                    reset({ triggerType: "SLA_BREACH" });
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={isSubmitting}>
                  Create rule
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit escalation rule</h2>
            <form onSubmit={handleEditSubmit(onEdit)} className="mt-4 flex max-h-[70vh] flex-col gap-4 overflow-y-auto pr-1" noValidate>
              <FormField label="Name" error={editErrors.name?.message} {...registerEdit("name")} />
              <FormField label="Description" error={editErrors.description?.message} {...registerEdit("description")} />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Trigger</label>
                <select
                  {...registerEdit("triggerType")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  {AUTOMATIC_TRIGGER_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
              {editTriggerType === "BREACH_DURATION" && (
                <FormField
                  label="Minutes after breach"
                  type="number"
                  error={editErrors.breachDurationMinutes?.message}
                  {...registerEdit("breachDurationMinutes")}
                />
              )}
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">SLA policy (optional — blank matches any)</label>
                <select
                  {...registerEdit("slaPolicyId")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  <option value="">Any SLA policy</option>
                  {policies.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">From support level (optional — blank matches any)</label>
                <select
                  {...registerEdit("fromSupportLevelId")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  <option value="">Any level</option>
                  {levels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.code})
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Target support group</label>
                <select
                  {...registerEdit("targetSupportGroupId")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} ({g.supportLevelCode})
                    </option>
                  ))}
                </select>
              </div>
              {SCOPE_FIELDS.map((f) => (
                <div key={f.key} className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-dark-700 dark:text-dark-200">{f.label} (optional — blank matches any)</label>
                  <select
                    {...registerEdit(f.key)}
                    className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                  >
                    <option value="">Any</option>
                    {scope[f.options].map((o) => (
                      <option key={o.id} value={o.id}>
                        {o.name}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
              <FormField
                label="Extra notification emails (comma-separated, optional)"
                error={editErrors.notifyEmails?.message}
                {...registerEdit("notifyEmails")}
              />
              <div className="mt-2 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setEditing(null)}>
                  Cancel
                </Button>
                <Button type="submit" loading={isEditSubmitting}>
                  Save changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="Delete escalation rule"
        description={pendingDelete ? `This permanently deletes "${pendingDelete.name}". This can't be undone.` : ""}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
