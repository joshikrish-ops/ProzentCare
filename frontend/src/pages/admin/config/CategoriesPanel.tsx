import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { FormField } from "../../../components/ui/FormField";
import { Pagination } from "../../../components/ui/Pagination";
import { ConfirmDeleteModal } from "../../../components/ui/ConfirmDeleteModal";
import { ViewDetailsModal } from "../../../components/ui/ViewDetailsModal";
import { SkeletonTableRows } from "../../../components/ui/Skeleton";
import { getApiErrorMessage } from "../../../services/api";
import { categoriesService } from "../../../services/config.service";
import { applicationsService } from "../../../services/applications.service";
import { useReferenceDataCrud } from "../../../hooks/useReferenceDataCrud";
import type { CategoryDto } from "../../../types/config";
import type { ApplicationDto } from "../../../types/application";
import { usePermission } from "../../../store/auth.store";

const createSchema = z.object({
  name: z.string().min(1, "Required"),
  description: z.string().optional(),
  applicationId: z.string().optional(),
});
type CreateForm = z.infer<typeof createSchema>;

const editSchema = z.object({
  name: z.string().min(1, "Required"),
  description: z.string().optional(),
  applicationId: z.string().optional(),
});
type EditForm = z.infer<typeof editSchema>;

/** PRD §13: categories "may optionally be associated with an application" — the same name is allowed once per application, and once more unscoped (see backend/src/modules/config/categories.repository.ts). */
export function CategoriesPanel() {
  const canCreate = usePermission("CONFIG_CREATE");
  const canUpdate = usePermission("CONFIG_UPDATE");
  const canDelete = usePermission("CONFIG_DELETE");
  const { setPage, pageSize, setPageSize, search, setSearch, result, loading, reload, toast } = useReferenceDataCrud(
    categoriesService,
    10,
    "Failed to load categories",
  );

  const [applications, setApplications] = useState<ApplicationDto[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<CategoryDto | null>(null);
  const [editing, setEditing] = useState<CategoryDto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<CategoryDto | null>(null);
  const [acting, setActing] = useState(false);

  useEffect(() => {
    void applicationsService
      .list({ page: 1, pageSize: 100, sortBy: "name", sortDir: "ASC" })
      .then((res) => setApplications(res.items))
      .catch(() => undefined);
  }, []);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateForm>({ resolver: zodResolver(createSchema) });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    formState: { errors: editErrors, isSubmitting: isEditSubmitting },
  } = useForm<EditForm>({ resolver: zodResolver(editSchema) });

  const onCreate = async (values: CreateForm) => {
    try {
      await categoriesService.create({ ...values, applicationId: values.applicationId || null });
      toast.show("success", `${values.name} was created`);
      setShowCreate(false);
      reset();
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create category"));
    }
  };

  const openEdit = (item: CategoryDto) => {
    setEditing(item);
    resetEdit({ name: item.name, description: item.description ?? "", applicationId: item.application?.id ?? "" });
  };

  const onEdit = async (values: EditForm) => {
    if (!editing) return;
    try {
      await categoriesService.update(editing.id, { ...values, applicationId: values.applicationId || null });
      toast.show("success", `${values.name} was updated`);
      setEditing(null);
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update category"));
    }
  };

  const toggleStatus = async (item: CategoryDto) => {
    setActing(true);
    try {
      await categoriesService.update(item.id, { status: item.status === "active" ? "inactive" : "active" });
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update category"));
    } finally {
      setActing(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setActing(true);
    try {
      await categoriesService.remove(pendingDelete.id);
      toast.show("success", `${pendingDelete.name} was deleted`);
      setPendingDelete(null);
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete category"));
    } finally {
      setActing(false);
    }
  };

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
            <Plus className="size-4" /> New category
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Application</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={4} />
            ) : result && result.items.length > 0 ? (
              result.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">{item.name}</td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{item.application?.name ?? "— (any application)"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        item.status === "active"
                          ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                          : "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300"
                      }`}
                    >
                      {item.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        onClick={() => setViewing(item)}
                        className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                        title={`View ${item.name}`}
                      >
                        <Eye className="size-4" />
                      </button>
                      {canUpdate && (
                        <button
                          onClick={() => openEdit(item)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={`Edit ${item.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                      )}
                      {canUpdate && (
                        <button
                          onClick={() => void toggleStatus(item)}
                          disabled={acting}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={item.status === "active" ? `Deactivate ${item.name}` : `Activate ${item.name}`}
                        >
                          <Power className="size-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => setPendingDelete(item)}
                          className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                          title={`Delete ${item.name}`}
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
                  No categories found.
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
            onPageSizeChange={setPageSize}
          />
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">New category</h2>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={errors.name?.message} {...register("name")} />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Application (optional)</label>
                <select
                  {...register("applicationId")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  <option value="">Any application</option>
                  {applications.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.name}
                    </option>
                  ))}
                </select>
              </div>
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
                  Create
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit category</h2>
            <form onSubmit={handleEditSubmit(onEdit)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={editErrors.name?.message} {...registerEdit("name")} />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Application (optional)</label>
                <select
                  {...registerEdit("applicationId")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  <option value="">Any application</option>
                  {applications.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.name}
                    </option>
                  ))}
                </select>
              </div>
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
                { label: "Application", value: viewing.application?.name ?? "Any application" },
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
        title="Delete category"
        description={pendingDelete ? `This permanently deletes "${pendingDelete.name}". This can't be undone.` : ""}
        loading={acting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
