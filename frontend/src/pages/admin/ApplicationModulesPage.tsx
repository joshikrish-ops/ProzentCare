import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Eye, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { Pagination } from "../../components/ui/Pagination";
import { ConfirmDeleteModal } from "../../components/ui/ConfirmDeleteModal";
import { ViewDetailsModal } from "../../components/ui/ViewDetailsModal";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { applicationModulesService } from "../../services/applicationModules.service";
import { applicationsService } from "../../services/applications.service";
import type { PaginatedResult } from "../../types/user";
import type { ApplicationDto } from "../../types/application";
import type { ApplicationModuleDto } from "../../types/applicationModule";
import { getApiErrorMessage } from "../../services/api";
import { usePermission } from "../../store/auth.store";

const createModuleSchema = z.object({
  name: z.string().min(1, "Required"),
  code: z.string().min(1, "Required"),
  description: z.string().optional(),
});
type CreateModuleForm = z.infer<typeof createModuleSchema>;

const editModuleSchema = z.object({
  name: z.string().min(1, "Required"),
  code: z.string().min(1, "Required"),
  description: z.string().optional(),
});
type EditModuleForm = z.infer<typeof editModuleSchema>;

const DEFAULT_PAGE_SIZE = 10;

/** PRD §26.4 "Manage Modules" — nested under one application, same relationship as Customers -> Customer Users (Sprint 3). */
export function ApplicationModulesPage() {
  const { applicationId } = useParams<{ applicationId: string }>();
  const toast = useToast();
  const canCreate = usePermission("APPLICATION_UPDATE");
  const canUpdate = usePermission("APPLICATION_UPDATE");
  const canDelete = usePermission("APPLICATION_UPDATE");

  const [application, setApplication] = useState<ApplicationDto | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<PaginatedResult<ApplicationModuleDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<ApplicationModuleDto | null>(null);
  const [editing, setEditing] = useState<ApplicationModuleDto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<ApplicationModuleDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    if (!applicationId) return;
    setLoading(true);
    try {
      const data = await applicationModulesService.list(applicationId, {
        page,
        pageSize,
        sortBy: "createdAt",
        sortDir: "DESC",
        search: search || undefined,
      });
      setResult(data);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load modules"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, search, applicationId]);

  const handlePageSizeChange = (size: number) => {
    setPage(1);
    setPageSize(size);
  };

  useEffect(() => {
    if (applicationId) void applicationsService.getById(applicationId).then(setApplication).catch(() => undefined);
  }, [applicationId]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateModuleForm>({ resolver: zodResolver(createModuleSchema) });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    formState: { errors: editErrors, isSubmitting: isEditSubmitting },
  } = useForm<EditModuleForm>({ resolver: zodResolver(editModuleSchema) });

  const openEdit = (module: ApplicationModuleDto) => {
    setEditing(module);
    resetEdit({ name: module.name, code: module.code, description: module.description ?? "" });
  };

  const onEdit = async (values: EditModuleForm) => {
    if (!editing || !applicationId) return;
    try {
      await applicationModulesService.update(applicationId, editing.id, values);
      toast.show("success", `${values.name} was updated`);
      setEditing(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update module"));
    }
  };

  const onCreate = async (values: CreateModuleForm) => {
    if (!applicationId) return;
    try {
      await applicationModulesService.create(applicationId, values);
      toast.show("success", `${values.name} was created`);
      setShowCreate(false);
      reset();
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create module"));
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete || !applicationId) return;
    setDeleting(true);
    try {
      await applicationModulesService.remove(applicationId, pendingDelete.id);
      toast.show("success", `${pendingDelete.name} was deleted`);
      setPendingDelete(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete module"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppLayout
      title={application ? `${application.name} — Modules` : "Application modules"}
      subtitle="Sub-areas of this application tickets can be filed against"
      actions={
        canCreate && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="size-4" /> New module
          </Button>
        )
      }
    >
      <Link
        to="/admin/applications"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-dark-500 hover:text-dark-900 dark:text-dark-400 dark:hover:text-dark-50"
      >
        <ArrowLeft className="size-4" /> Back to applications
      </Link>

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
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={4} />
            ) : result && result.items.length > 0 ? (
              result.items.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">{m.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-dark-600 dark:text-dark-300">{m.code}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        m.status === "active"
                          ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                          : "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300"
                      }`}
                    >
                      {m.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        onClick={() => setViewing(m)}
                        className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                        aria-label={`View ${m.name}`}
                      >
                        <Eye className="size-4" />
                      </button>
                      {canUpdate && (
                        <button
                          onClick={() => openEdit(m)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          aria-label={`Edit ${m.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => setPendingDelete(m)}
                          className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                          aria-label={`Delete ${m.name}`}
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
                <td colSpan={4} className="px-4 py-8 text-center text-dark-500 dark:text-dark-400">
                  No modules found for this application yet.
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
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">New module</h2>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={errors.name?.message} {...register("name")} />
              <FormField label="Code" hint="Unique within this application" error={errors.code?.message} {...register("code")} />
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
                  Create module
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit module</h2>
            <form onSubmit={handleEditSubmit(onEdit)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={editErrors.name?.message} {...registerEdit("name")} />
              <FormField label="Code" error={editErrors.code?.message} {...registerEdit("code")} />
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
                { label: "Description", value: viewing.description },
                { label: "Status", value: viewing.status },
                { label: "Created", value: new Date(viewing.createdAt).toLocaleString() },
                { label: "Updated", value: new Date(viewing.updatedAt).toLocaleString() },
              ]
            : []
        }
      />

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="Delete module"
        description={pendingDelete ? `This permanently deletes the "${pendingDelete.name}" module. This can't be undone.` : ""}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppLayout>
  );
}
