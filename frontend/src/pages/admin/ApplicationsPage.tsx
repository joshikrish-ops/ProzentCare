import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, Pencil, Plus, Power, Search, Settings2, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { Pagination } from "../../components/ui/Pagination";
import { ConfirmDeleteModal } from "../../components/ui/ConfirmDeleteModal";
import { ViewDetailsModal } from "../../components/ui/ViewDetailsModal";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { applicationsService } from "../../services/applications.service";
import type { PaginatedResult } from "../../types/user";
import type { ApplicationDto } from "../../types/application";
import { getApiErrorMessage } from "../../services/api";
import { usePermission } from "../../store/auth.store";

const createApplicationSchema = z.object({
  name: z.string().min(1, "Required"),
  code: z.string().min(1, "Required"),
  description: z.string().optional(),
  version: z.string().optional(),
  owner: z.string().optional(),
  /** Round-2 gap-fix (Tier 3 #7) — the backend has fully supported `logo` since Sprint 4; this was the only missing piece. */
  logo: z.string().optional(),
});
type CreateApplicationForm = z.infer<typeof createApplicationSchema>;

const editApplicationSchema = z.object({
  name: z.string().min(1, "Required"),
  code: z.string().min(1, "Required"),
  description: z.string().optional(),
  version: z.string().optional(),
  owner: z.string().optional(),
  logo: z.string().optional(),
});
type EditApplicationForm = z.infer<typeof editApplicationSchema>;

const DEFAULT_PAGE_SIZE = 10;

type PendingAction = { application: ApplicationDto; kind: "deactivate" | "delete" } | null;

/** PRD §26.4: Create/Edit/Activate/Deactivate + "Manage Modules" (its own nested page, /admin/applications/:id/modules). */
export function ApplicationsPage() {
  const toast = useToast();
  const canCreate = usePermission("APPLICATION_CREATE");
  const canUpdate = usePermission("APPLICATION_UPDATE");
  const canDelete = usePermission("APPLICATION_DELETE");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<PaginatedResult<ApplicationDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<ApplicationDto | null>(null);
  const [editing, setEditing] = useState<ApplicationDto | null>(null);
  const [pending, setPending] = useState<PendingAction>(null);
  const [acting, setActing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await applicationsService.list({
        page,
        pageSize,
        sortBy: "createdAt",
        sortDir: "DESC",
        search: search || undefined,
      });
      setResult(data);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load applications"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, search]);

  const handlePageSizeChange = (size: number) => {
    setPage(1);
    setPageSize(size);
  };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateApplicationForm>({ resolver: zodResolver(createApplicationSchema) });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    formState: { errors: editErrors, isSubmitting: isEditSubmitting },
  } = useForm<EditApplicationForm>({ resolver: zodResolver(editApplicationSchema) });

  const openEdit = (application: ApplicationDto) => {
    setEditing(application);
    resetEdit({
      name: application.name,
      code: application.code,
      description: application.description ?? "",
      version: application.version ?? "",
      owner: application.owner ?? "",
      logo: application.logo ?? "",
    });
  };

  const onEdit = async (values: EditApplicationForm) => {
    if (!editing) return;
    try {
      await applicationsService.update(editing.id, values);
      toast.show("success", `${values.name} was updated`);
      setEditing(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update application"));
    }
  };

  const onCreate = async (values: CreateApplicationForm) => {
    try {
      await applicationsService.create(values);
      toast.show("success", `${values.name} was created`);
      setShowCreate(false);
      reset();
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create application"));
    }
  };

  const activate = async (application: ApplicationDto) => {
    setActing(true);
    try {
      await applicationsService.updateStatus(application.id, "active");
      toast.show("success", `${application.name} was activated`);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to activate application"));
    } finally {
      setActing(false);
    }
  };

  const confirmPending = async () => {
    if (!pending) return;
    setActing(true);
    try {
      if (pending.kind === "deactivate") {
        await applicationsService.updateStatus(pending.application.id, "inactive");
        toast.show("success", `${pending.application.name} was deactivated`);
      } else {
        await applicationsService.remove(pending.application.id);
        toast.show("success", `${pending.application.name} was deleted`);
      }
      setPending(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, `Failed to ${pending.kind} application`));
    } finally {
      setActing(false);
    }
  };

  return (
    <AppLayout
      title="Applications"
      subtitle="The applications customers file tickets against"
      actions={
        canCreate && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="size-4" /> New application
          </Button>
        )
      }
    >
      <div className="mb-4 flex items-center gap-2">
        <div className="relative w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-dark-400" />
          <input
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search by name or code"
            className="w-full rounded-md border border-dark-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Code</th>
              <th className="px-4 py-3 font-medium">Version</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={5} />
            ) : result && result.items.length > 0 ? (
              result.items.map((app) => (
                <tr key={app.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">{app.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-dark-600 dark:text-dark-300">{app.code}</td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{app.version ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        app.status === "active"
                          ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                          : "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300"
                      }`}
                    >
                      {app.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        onClick={() => setViewing(app)}
                        className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                        title={`View ${app.name}`}
                        aria-label={`View ${app.name}`}
                      >
                        <Eye className="size-4" />
                      </button>
                      {canUpdate && (
                        <button
                          onClick={() => openEdit(app)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={`Edit ${app.name}`}
                          aria-label={`Edit ${app.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                      )}
                      <Link
                        to={`/admin/applications/${app.id}/modules`}
                        className="flex items-center gap-1 text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                        title={`Manage ${app.name}'s modules`}
                      >
                        <Settings2 className="size-4" />
                      </Link>
                      {canUpdate && (
                        <button
                          onClick={() =>
                            app.status === "active" ? setPending({ application: app, kind: "deactivate" }) : void activate(app)
                          }
                          disabled={acting}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={app.status === "active" ? `Deactivate ${app.name}` : `Activate ${app.name}`}
                        >
                          <Power className="size-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => setPending({ application: app, kind: "delete" })}
                          className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                          title={`Delete ${app.name}`}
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
                <td colSpan={5} className="px-4 py-8 text-center text-dark-500 dark:text-dark-400">
                  No applications found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {result && result.total > 0 && (
          <Pagination
            page={result.page}
            pageSize={result.pageSize}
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
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">New application</h2>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={errors.name?.message} {...register("name")} />
              <FormField label="Code" hint="A short, stable identifier" error={errors.code?.message} {...register("code")} />
              <FormField label="Version" error={errors.version?.message} {...register("version")} />
              <FormField label="Owner" hint="Team or person accountable for this application" error={errors.owner?.message} {...register("owner")} />
              <FormField label="Logo URL" error={errors.logo?.message} {...register("logo")} />
              <FormField label="Description" error={errors.description?.message} {...register("description")} />
              <div className="mt-2 flex justify-end gap-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowCreate(false);
                    reset();
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={isSubmitting}>
                  Create application
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit application</h2>
            <form onSubmit={handleEditSubmit(onEdit)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={editErrors.name?.message} {...registerEdit("name")} />
              <FormField label="Code" error={editErrors.code?.message} {...registerEdit("code")} />
              <FormField label="Version" error={editErrors.version?.message} {...registerEdit("version")} />
              <FormField label="Owner" error={editErrors.owner?.message} {...registerEdit("owner")} />
              <FormField label="Logo URL" error={editErrors.logo?.message} {...registerEdit("logo")} />
              <FormField label="Description" error={editErrors.description?.message} {...registerEdit("description")} />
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

      <ViewDetailsModal
        open={Boolean(viewing)}
        title={viewing?.name ?? ""}
        onClose={() => setViewing(null)}
        fields={
          viewing
            ? [
                { label: "Name", value: viewing.name },
                { label: "Code", value: viewing.code },
                { label: "Version", value: viewing.version },
                { label: "Owner", value: viewing.owner },
                { label: "Logo URL", value: viewing.logo },
                { label: "Description", value: viewing.description },
                { label: "Status", value: viewing.status },
                { label: "Created by", value: viewing.createdByName },
                { label: "Created", value: new Date(viewing.createdAt).toLocaleString() },
                { label: "Updated", value: new Date(viewing.updatedAt).toLocaleString() },
              ]
            : []
        }
      />

      <ConfirmDeleteModal
        open={Boolean(pending)}
        title={pending?.kind === "delete" ? "Delete application" : "Deactivate application"}
        confirmLabel={pending?.kind === "delete" ? "Delete" : "Deactivate"}
        description={
          pending?.kind === "delete"
            ? `This permanently removes ${pending.application.name}. This can't be undone.`
            : pending
              ? `${pending.application.name} will no longer be selectable for new tickets until reactivated.`
              : ""
        }
        loading={acting}
        onConfirm={confirmPending}
        onCancel={() => setPending(null)}
      />
    </AppLayout>
  );
}
