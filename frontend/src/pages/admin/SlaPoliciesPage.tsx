import { useEffect, useState, type FormEvent } from "react";
import { Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { Pagination } from "../../components/ui/Pagination";
import { ConfirmDeleteModal } from "../../components/ui/ConfirmDeleteModal";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { getApiErrorMessage } from "../../services/api";
import { businessCalendarsService } from "../../services/businessCalendars.service";
import { EMPTY_SCOPE_OPTIONS, loadScopeOptions, type Option, type ScopeOptions } from "../../services/scopeOptions";
import { slaPoliciesService } from "../../services/slaPolicies.service";
import { usePermission } from "../../store/auth.store";
import type { PaginatedResult } from "../../types/user";
import type { SlaCalculationMode, SlaPolicyDto, SlaPolicyRuleInput } from "../../types/slaPolicy";

const POLICY_SCOPE = [
  { key: "customerId", label: "Customer", options: "customers" },
  { key: "applicationId", label: "Application", options: "applications" },
  { key: "ticketTypeId", label: "Ticket type", options: "ticketTypes" },
  { key: "severityId", label: "Severity", options: "severities" },
] as const;

const RULE_FIELDS = [
  { key: "responseTimeMinutes", label: "Response (min)" },
  { key: "resolutionTimeMinutes", label: "Resolution (min)" },
  { key: "warningThresholdPercent", label: "Warning %" },
  { key: "criticalThresholdPercent", label: "Critical %" },
  { key: "warningRemainingMinutes", label: "Warn at min left" },
] as const;

type ScopeKey = (typeof POLICY_SCOPE)[number]["key"];
type RuleKey = (typeof RULE_FIELDS)[number]["key"];
type RuleDraft = Record<RuleKey, string>;

interface Draft {
  id: string | null;
  name: string;
  description: string;
  scope: Record<ScopeKey, string>;
  effectiveFrom: string;
  effectiveTo: string;
  calculationMode: SlaCalculationMode;
  businessCalendarId: string;
  /** Keyed by priority id; a priority with no response and resolution time gets no rule. */
  rules: Record<string, RuleDraft>;
  /** The targets as loaded, so that saving only makes a new version when they changed. */
  savedVersion: string | null;
}

const EMPTY_RULE: RuleDraft = {
  responseTimeMinutes: "",
  resolutionTimeMinutes: "",
  warningThresholdPercent: "",
  criticalThresholdPercent: "",
  warningRemainingMinutes: "",
};

const NEW_DRAFT: Draft = {
  id: null,
  name: "",
  description: "",
  scope: { customerId: "", applicationId: "", ticketTypeId: "", severityId: "" },
  effectiveFrom: "",
  effectiveTo: "",
  calculationMode: "business_hours",
  businessCalendarId: "",
  rules: {},
  savedVersion: null,
};

const inputClass =
  "w-full rounded-md border border-dark-300 bg-white px-2 py-1.5 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

/** The filled-in rows as the API takes them. Throws with a message when a row is only partly filled. */
function toRules(draft: Draft, priorities: Option[]): SlaPolicyRuleInput[] {
  return priorities.flatMap((priority) => {
    const row = draft.rules[priority.id];
    if (!row || Object.values(row).every((v) => v === "")) return [];
    if (!row.responseTimeMinutes || !row.resolutionTimeMinutes) {
      throw new Error(`${priority.name}: enter both a response and a resolution time`);
    }
    const rule = Object.fromEntries(RULE_FIELDS.filter((f) => row[f.key] !== "").map((f) => [f.key, Number(row[f.key])]));
    return [{ priorityId: priority.id, ...rule } as SlaPolicyRuleInput];
  });
}

const versionSignature = (draft: Draft, rules: SlaPolicyRuleInput[]) =>
  JSON.stringify([draft.calculationMode, draft.businessCalendarId, rules]);

export function SlaPoliciesPage() {
  const toast = useToast();
  const canCreate = usePermission("SLA_CREATE");
  const canUpdate = usePermission("SLA_UPDATE");
  const canDelete = usePermission("SLA_DELETE");
  const canActivate = usePermission("SLA_ACTIVATE");
  const canDeactivate = usePermission("SLA_DEACTIVATE");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<PaginatedResult<SlaPolicyDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [scope, setScope] = useState<ScopeOptions>(EMPTY_SCOPE_OPTIONS);
  const [calendars, setCalendars] = useState<Option[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<SlaPolicyDto | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setResult(await slaPoliciesService.list({ page, pageSize, search: search || undefined }));
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load SLA policies"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, search]);

  useEffect(() => {
    loadScopeOptions().then(setScope).catch(() => undefined);
    businessCalendarsService
      .list({ page: 1, pageSize: 100, sortBy: "name", sortDir: "ASC" })
      .then((res) => setCalendars(res.items))
      .catch(() => setCalendars([]));
  }, []);

  const openEdit = async (policy: SlaPolicyDto) => {
    try {
      const detail = await slaPoliciesService.getById(policy.id);
      const version = detail.currentVersion;
      const next: Draft = {
        id: detail.id,
        name: detail.name,
        description: detail.description ?? "",
        scope: {
          customerId: detail.customerId ?? "",
          applicationId: detail.applicationId ?? "",
          ticketTypeId: detail.ticketTypeId ?? "",
          severityId: detail.severityId ?? "",
        },
        effectiveFrom: detail.effectiveFrom?.slice(0, 10) ?? "",
        effectiveTo: detail.effectiveTo?.slice(0, 10) ?? "",
        calculationMode: version?.calculationMode ?? "business_hours",
        businessCalendarId: version?.businessCalendarId ?? "",
        rules: Object.fromEntries(
          (version?.rules ?? []).map((r) => [
            r.priorityId,
            Object.fromEntries(RULE_FIELDS.map((f) => [f.key, r[f.key] == null ? "" : String(r[f.key])])) as RuleDraft,
          ]),
        ),
        savedVersion: null,
      };
      next.savedVersion = version ? versionSignature(next, toRules(next, scope.priorities)) : null;
      setDraft(next);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load this SLA policy"));
    }
  };

  const setRule = (priorityId: string, key: RuleKey, value: string) =>
    setDraft((d) => d && { ...d, rules: { ...d.rules, [priorityId]: { ...(d.rules[priorityId] ?? EMPTY_RULE), [key]: value } } });

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft) return;
    let rules: SlaPolicyRuleInput[];
    try {
      if (!draft.name.trim()) throw new Error("Enter a policy name");
      rules = toRules(draft, scope.priorities);
      if (rules.length === 0) throw new Error("Enter the targets for at least one priority");
      if (draft.effectiveFrom && draft.effectiveTo && draft.effectiveTo < draft.effectiveFrom) {
        throw new Error("The end date is before the start date");
      }
    } catch (err) {
      toast.show("error", (err as Error).message);
      return;
    }

    setSaving(true);
    try {
      const input = {
        name: draft.name.trim(),
        description: draft.description,
        customerId: draft.scope.customerId || null,
        applicationId: draft.scope.applicationId || null,
        ticketTypeId: draft.scope.ticketTypeId || null,
        severityId: draft.scope.severityId || null,
        effectiveFrom: draft.effectiveFrom || null,
        // The end date is included, so the policy runs to the end of that day.
        effectiveTo: draft.effectiveTo ? `${draft.effectiveTo}T23:59:59.999Z` : null,
      };
      let id = draft.id;
      if (id) {
        await slaPoliciesService.update(id, input);
      } else {
        id = (await slaPoliciesService.create(input)).id;
        // Keep the new id, so a retry after a failed version does not create a second policy.
        setDraft({ ...draft, id });
      }
      if (versionSignature(draft, rules) !== draft.savedVersion) {
        await slaPoliciesService.createVersion(id, {
          calculationMode: draft.calculationMode,
          businessCalendarId: draft.calculationMode === "business_hours" ? draft.businessCalendarId || undefined : undefined,
          rules,
        });
      }
      toast.show("success", `${draft.name} was saved`);
      setDraft(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to save this SLA policy"));
      void load();
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (policy: SlaPolicyDto) => {
    try {
      await slaPoliciesService.setActive(policy.id, !policy.isActive);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to change this SLA policy"));
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    try {
      await slaPoliciesService.remove(pendingDelete.id);
      toast.show("success", `${pendingDelete.name} was deleted`);
      setPendingDelete(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete this SLA policy"));
    }
  };

  const scopeLabel = (p: SlaPolicyDto) =>
    [p.customerName, p.applicationName, p.ticketTypeName, p.severityName].filter(Boolean).join(" · ") || "All tickets";

  const iconClass = "text-dark-400 hover:text-brand-600 dark:hover:text-brand-400";

  return (
    <AppLayout
      title="SLA Policies"
      subtitle="Response and resolution targets, by customer, application, ticket type and severity"
      actions={
        canCreate && (
          <Button onClick={() => setDraft(NEW_DRAFT)}>
            <Plus className="size-4" /> New policy
          </Button>
        )
      }
    >
      <div className="relative mb-4 w-72">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-dark-400" />
        <input
          value={search}
          onChange={(e) => {
            setPage(1);
            setSearch(e.target.value);
          }}
          placeholder="Search by name"
          className={`${inputClass} pl-9`}
        />
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              {["Name", "Applies to", "In effect", "Version", "Status", "Actions"].map((h) => (
                <th key={h} className="px-4 py-3 font-medium">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 text-dark-700 dark:divide-dark-800 dark:text-dark-200">
            {loading ? (
              <SkeletonTableRows rows={5} columns={6} />
            ) : result && result.items.length > 0 ? (
              result.items.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">{p.name}</td>
                  <td className="px-4 py-3">{scopeLabel(p)}</td>
                  <td className="px-4 py-3">
                    {p.effectiveFrom || p.effectiveTo
                      ? `${p.effectiveFrom?.slice(0, 10) ?? "…"} to ${p.effectiveTo?.slice(0, 10) ?? "…"}`
                      : "Always"}
                  </td>
                  <td className="px-4 py-3">{p.currentVersionNumber ?? "—"}</td>
                  <td className="px-4 py-3">{p.isActive ? "active" : "inactive"}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {canUpdate && (
                        <button onClick={() => void openEdit(p)} className={iconClass} aria-label={`Edit ${p.name}`} title={`Edit ${p.name}`}>
                          <Pencil className="size-4" />
                        </button>
                      )}
                      {(p.isActive ? canDeactivate : canActivate) && (
                        <button
                          onClick={() => void toggleActive(p)}
                          className={iconClass}
                          aria-label={`${p.isActive ? "Deactivate" : "Activate"} ${p.name}`}
                          title={`${p.isActive ? "Deactivate" : "Activate"} ${p.name}`}
                        >
                          <Power className="size-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button onClick={() => setPendingDelete(p)} className={iconClass} aria-label={`Delete ${p.name}`} title={`Delete ${p.name}`}>
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-dark-500">
                  No SLA policies found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {result && result.total > 0 && (
          <Pagination
            page={page}
            pageSize={pageSize}
            total={result.total}
            totalPages={result.totalPages}
            onPageChange={setPage}
            onPageSizeChange={(size) => {
              setPage(1);
              setPageSize(size);
            }}
          />
        )}
      </div>

      {draft && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-3xl rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">
              {draft.id ? "Edit SLA policy" : "New SLA policy"}
            </h2>
            <form onSubmit={save} className="mt-4 flex max-h-[75vh] flex-col gap-4 overflow-y-auto pr-1" noValidate>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <FormField label="Name" name="name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                <FormField
                  label="Description"
                  name="description"
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                />
                {POLICY_SCOPE.map((f) => (
                  <label key={f.key} className="flex flex-col gap-1 text-sm font-medium text-dark-700 dark:text-dark-200">
                    {f.label}
                    <select
                      className={inputClass}
                      value={draft.scope[f.key]}
                      onChange={(e) => setDraft({ ...draft, scope: { ...draft.scope, [f.key]: e.target.value } })}
                    >
                      <option value="">Any</option>
                      {scope[f.options].map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <FormField
                  label="Effective from (optional)"
                  name="effectiveFrom"
                  type="date"
                  value={draft.effectiveFrom}
                  onChange={(e) => setDraft({ ...draft, effectiveFrom: e.target.value })}
                />
                <FormField
                  label="Effective to (optional)"
                  name="effectiveTo"
                  type="date"
                  value={draft.effectiveTo}
                  onChange={(e) => setDraft({ ...draft, effectiveTo: e.target.value })}
                />
                <label className="flex flex-col gap-1 text-sm font-medium text-dark-700 dark:text-dark-200">
                  Clock
                  <select
                    className={inputClass}
                    value={draft.calculationMode}
                    onChange={(e) => setDraft({ ...draft, calculationMode: e.target.value as SlaCalculationMode })}
                  >
                    <option value="business_hours">Business hours</option>
                    <option value="24x7">24x7</option>
                  </select>
                </label>
                {draft.calculationMode === "business_hours" && (
                  <label className="flex flex-col gap-1 text-sm font-medium text-dark-700 dark:text-dark-200">
                    Business calendar
                    <select
                      className={inputClass}
                      value={draft.businessCalendarId}
                      onChange={(e) => setDraft({ ...draft, businessCalendarId: e.target.value })}
                    >
                      <option value="">Default calendar</option>
                      {calendars.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="text-dark-500 dark:text-dark-400">
                    <tr>
                      <th className="py-2 pr-2 font-medium">Priority</th>
                      {RULE_FIELDS.map((f) => (
                        <th key={f.key} className="px-1 py-2 font-medium">
                          {f.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {scope.priorities.map((priority) => (
                      <tr key={priority.id}>
                        <td className="py-1 pr-2 text-dark-700 dark:text-dark-200">{priority.name}</td>
                        {RULE_FIELDS.map((f) => (
                          <td key={f.key} className="px-1 py-1">
                            <input
                              type="number"
                              min={1}
                              aria-label={`${priority.name} ${f.label}`}
                              value={draft.rules[priority.id]?.[f.key] ?? ""}
                              onChange={(e) => setRule(priority.id, f.key, e.target.value)}
                              className={inputClass}
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-sm text-dark-500 dark:text-dark-400">
                Changing the clock or the targets saves a new version. Tickets already running keep the targets they started with.
                {draft.id ? "" : " A new policy is inactive until you activate it."}
              </p>

              <div className="flex justify-end gap-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setDraft(null);
                    void load();
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={saving}>
                  Save policy
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="Delete SLA policy"
        description={pendingDelete ? `This deletes "${pendingDelete.name}". This can't be undone.` : ""}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppLayout>
  );
}
