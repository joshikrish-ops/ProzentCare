import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Check, Eye, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { FormField } from "../../../components/ui/FormField";
import { Pagination } from "../../../components/ui/Pagination";
import { ConfirmDeleteModal } from "../../../components/ui/ConfirmDeleteModal";
import { ViewDetailsModal } from "../../../components/ui/ViewDetailsModal";
import { SkeletonTableRows } from "../../../components/ui/Skeleton";
import { getApiErrorMessage } from "../../../services/api";
import { statusesService } from "../../../services/config.service";
import { useReferenceDataCrud } from "../../../hooks/useReferenceDataCrud";
import type { StatusDto } from "../../../types/config";
import { usePermission } from "../../../store/auth.store";
import { UnusedStatusesNote } from "../../../components/phase3/UnusedStatusesNote";

const createSchema = z.object({
  name: z.string().min(1, "Required"),
  code: z.string().min(1, "Required"),
  description: z.string().optional(),
  isInitial: z.boolean().optional(),
  isResolved: z.boolean().optional(),
  isClosed: z.boolean().optional(),
  pausesSla: z.boolean().optional(),
  pausesResponseSla: z.boolean().optional(),
});
type CreateForm = z.infer<typeof createSchema>;

const editSchema = z.object({
  name: z.string().min(1, "Required"),
  code: z.string().min(1, "Required"),
  description: z.string().optional(),
  isInitial: z.boolean().optional(),
  isResolved: z.boolean().optional(),
  isClosed: z.boolean().optional(),
  pausesSla: z.boolean().optional(),
  pausesResponseSla: z.boolean().optional(),
});
type EditForm = z.infer<typeof editSchema>;

function Flag({ on }: { on: boolean }) {
  return on ? <Check className="size-4 text-brand-600 dark:text-brand-400" aria-label="Yes" /> : <span className="text-dark-300 dark:text-dark-600">—</span>;
}

/**
 * PRD §14: the default New -> Open -> Assigned -> In Progress -> Resolved
 * -> Closed workflow plus configurable extras. `isInitial`/`isResolved`/
 * `isClosed` are the flags later sprints (development plan §4) key
 * workflow/SLA logic off — this panel surfaces them as plain checkboxes,
 * not a status-name special case.
 */
export function StatusesPanel() {
  const canCreate = usePermission("CONFIG_CREATE");
  const canUpdate = usePermission("CONFIG_UPDATE");
  const canDelete = usePermission("CONFIG_DELETE");
  const { setPage, pageSize, setPageSize, search, setSearch, result, loading, reload, toast } = useReferenceDataCrud(
    statusesService,
    10,
    "Failed to load statuses",
  );

  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<StatusDto | null>(null);
  const [editing, setEditing] = useState<StatusDto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<StatusDto | null>(null);
  const [acting, setActing] = useState(false);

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
      await statusesService.create(values);
      toast.show("success", `${values.name} was created`);
      setShowCreate(false);
      reset();
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create status"));
    }
  };

  const openEdit = (item: StatusDto) => {
    setEditing(item);
    resetEdit({
      name: item.name,
      code: item.code,
      description: item.description ?? "",
      isInitial: item.isInitial,
      isResolved: item.isResolved,
      isClosed: item.isClosed,
      pausesSla: item.pausesSla,
      pausesResponseSla: item.pausesResponseSla,
    });
  };

  const onEdit = async (values: EditForm) => {
    if (!editing) return;
    try {
      await statusesService.update(editing.id, values);
      toast.show("success", `${values.name} was updated`);
      setEditing(null);
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update status"));
    }
  };

  const toggleStatus = async (item: StatusDto) => {
    setActing(true);
    try {
      await statusesService.update(item.id, { status: item.status === "active" ? "inactive" : "active" });
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update status"));
    } finally {
      setActing(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setActing(true);
    try {
      await statusesService.remove(pendingDelete.id);
      toast.show("success", `${pendingDelete.name} was deleted`);
      setPendingDelete(null);
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete status"));
    } finally {
      setActing(false);
    }
  };

  return (
    <div>
      <UnusedStatusesNote refreshKey={result} />
      <div className="mb-4 flex items-center justify-between gap-2">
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
        {canCreate && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="size-4" /> New status
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th className="px-4 py-3 font-medium">Code</th>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 text-center font-medium">Initial</th>
              <th className="px-4 py-3 text-center font-medium">Resolved</th>
              <th className="px-4 py-3 text-center font-medium">Closed</th>
              <th className="px-4 py-3 text-center font-medium">Pauses SLA</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={7} />
            ) : result && result.items.length > 0 ? (
              result.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-mono text-xs text-dark-600 dark:text-dark-300">{item.code}</td>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">{item.name}</td>
                  <td className="px-4 py-3 text-center">
                    <Flag on={item.isInitial} />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Flag on={item.isResolved} />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Flag on={item.isClosed} />
                  </td>
                  <td className="px-4 py-3 text-center">
                    <Flag on={item.pausesSla} />
                  </td>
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
                <td colSpan={8} className="px-4 py-8 text-center text-dark-500 dark:text-dark-400">
                  No statuses found.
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
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">New status</h2>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex flex-col gap-4" noValidate>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Code" error={errors.code?.message} {...register("code")} />
                <FormField label="Name" error={errors.name?.message} {...register("name")} />
              </div>
              <FormField label="Description" error={errors.description?.message} {...register("description")} />
              <div className="flex gap-4 text-sm text-dark-700 dark:text-dark-200">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" {...register("isInitial")} /> Initial
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" {...register("isResolved")} /> Resolved
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" {...register("isClosed")} /> Closed
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" {...register("pausesSla")} /> Pauses resolution SLA
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" {...register("pausesResponseSla")} /> Pauses response SLA
                </label>
              </div>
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
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit status</h2>
            <form onSubmit={handleEditSubmit(onEdit)} className="mt-4 flex flex-col gap-4" noValidate>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Code" error={editErrors.code?.message} {...registerEdit("code")} />
                <FormField label="Name" error={editErrors.name?.message} {...registerEdit("name")} />
              </div>
              <FormField label="Description" error={editErrors.description?.message} {...registerEdit("description")} />
              <div className="flex gap-4 text-sm text-dark-700 dark:text-dark-200">
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" {...registerEdit("isInitial")} /> Initial
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" {...registerEdit("isResolved")} /> Resolved
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" {...registerEdit("isClosed")} /> Closed
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" {...registerEdit("pausesSla")} /> Pauses resolution SLA
                </label>
                <label className="flex items-center gap-1.5">
                  <input type="checkbox" {...registerEdit("pausesResponseSla")} /> Pauses response SLA
                </label>
              </div>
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
                { label: "Initial", value: viewing.isInitial ? "Yes" : "No" },
                { label: "Resolved", value: viewing.isResolved ? "Yes" : "No" },
                { label: "Closed", value: viewing.isClosed ? "Yes" : "No" },
                { label: "Pauses resolution SLA", value: viewing.pausesSla ? "Yes" : "No" },
                { label: "Pauses response SLA", value: viewing.pausesResponseSla ? "Yes" : "No" },
                { label: "Status", value: viewing.status },
                { label: "Created", value: new Date(viewing.createdAt).toLocaleString() },
                { label: "Updated", value: new Date(viewing.updatedAt).toLocaleString() },
              ]
            : []
        }
      />

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="Delete status"
        description={pendingDelete ? `This permanently deletes "${pendingDelete.name}". This can't be undone.` : ""}
        loading={acting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
