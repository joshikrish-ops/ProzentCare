import { useState } from "react";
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
import { ticketTypesService } from "../../../services/config.service";
import { useReferenceDataCrud } from "../../../hooks/useReferenceDataCrud";
import type { TicketTypeDto } from "../../../types/config";
import { usePermission } from "../../../store/auth.store";

const createSchema = z.object({
  name: z.string().min(1, "Required"),
  description: z.string().optional(),
});
type CreateForm = z.infer<typeof createSchema>;

const editSchema = z.object({
  name: z.string().min(1, "Required"),
  description: z.string().optional(),
});
type EditForm = z.infer<typeof editSchema>;

/** PRD §10: Defect/Incident/Service Request/Enhancement/Question ship seeded; admins can add more here. */
export function TicketTypesPanel() {
  const canCreate = usePermission("CONFIG_CREATE");
  const canUpdate = usePermission("CONFIG_UPDATE");
  const canDelete = usePermission("CONFIG_DELETE");
  const { setPage, pageSize, setPageSize, search, setSearch, result, loading, reload, toast } = useReferenceDataCrud(
    ticketTypesService,
    10,
    "Failed to load ticket types",
  );

  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<TicketTypeDto | null>(null);
  const [editing, setEditing] = useState<TicketTypeDto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TicketTypeDto | null>(null);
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
      await ticketTypesService.create(values);
      toast.show("success", `${values.name} was created`);
      setShowCreate(false);
      reset();
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create ticket type"));
    }
  };

  const openEdit = (item: TicketTypeDto) => {
    setEditing(item);
    resetEdit({ name: item.name, description: item.description ?? "" });
  };

  const onEdit = async (values: EditForm) => {
    if (!editing) return;
    try {
      await ticketTypesService.update(editing.id, values);
      toast.show("success", `${values.name} was updated`);
      setEditing(null);
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update ticket type"));
    }
  };

  const toggleStatus = async (item: TicketTypeDto) => {
    setActing(true);
    try {
      await ticketTypesService.update(item.id, { status: item.status === "active" ? "inactive" : "active" });
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update ticket type"));
    } finally {
      setActing(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setActing(true);
    try {
      await ticketTypesService.remove(pendingDelete.id);
      toast.show("success", `${pendingDelete.name} was deleted`);
      setPendingDelete(null);
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete ticket type"));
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
            <Plus className="size-4" /> New ticket type
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Description</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={4} />
            ) : result && result.items.length > 0 ? (
              result.items.map((t) => (
                <tr key={t.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">{t.name}</td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{t.description ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        t.status === "active"
                          ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                          : "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300"
                      }`}
                    >
                      {t.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        onClick={() => setViewing(t)}
                        className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                        title={`View ${t.name}`}
                      >
                        <Eye className="size-4" />
                      </button>
                      {canUpdate && (
                        <button
                          onClick={() => openEdit(t)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={`Edit ${t.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                      )}
                      {canUpdate && (
                        <button
                          onClick={() => void toggleStatus(t)}
                          disabled={acting}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={t.status === "active" ? `Deactivate ${t.name}` : `Activate ${t.name}`}
                        >
                          <Power className="size-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => setPendingDelete(t)}
                          className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                          title={`Delete ${t.name}`}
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
                  No ticket types found.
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
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">New ticket type</h2>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={errors.name?.message} {...register("name")} />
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
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit ticket type</h2>
            <form onSubmit={handleEditSubmit(onEdit)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={editErrors.name?.message} {...registerEdit("name")} />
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
        title="Delete ticket type"
        description={pendingDelete ? `This permanently deletes "${pendingDelete.name}". This can't be undone.` : ""}
        loading={acting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
