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
import { useReferenceDataCrud } from "../../../hooks/useReferenceDataCrud";
import type { LeveledReferenceDto } from "../../../types/config";
import { usePermission } from "../../../store/auth.store";

// `level` stays a string in the form schema (an HTML input's value is
// always a string) and is converted to a number in onCreate below —
// `z.coerce.number()` here would make zodResolver's inferred input/output
// types diverge (input `unknown`, output `number`), which
// @hookform/resolvers' Resolver type can't reconcile (found while wiring
// this form up: `tsc -b` fails even though a plain `--noEmit` pass over
// the same file was clean, so `npm run build`, not just typecheck, is
// what actually catches it).
const createSchema = z.object({
  name: z.string().min(1, "Required"),
  code: z.string().min(1, "Required"),
  level: z.string().min(1, "Required"),
  description: z.string().optional(),
});
type CreateForm = z.infer<typeof createSchema>;

// Same string-vs-number rationale as createSchema above.
const editSchema = z.object({
  name: z.string().min(1, "Required"),
  code: z.string().min(1, "Required"),
  level: z.string().min(1, "Required"),
  description: z.string().optional(),
});
type EditForm = z.infer<typeof editSchema>;

interface LeveledReferenceService {
  list: (params: { page: number; pageSize: number; sortBy?: string; sortDir?: "ASC" | "DESC"; search?: string }) => Promise<{
    items: LeveledReferenceDto[];
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  }>;
  create: (input: { name: string; code: string; description?: string; level: number }) => Promise<LeveledReferenceDto>;
  update: (
    id: string,
    input: Partial<{ name: string; code: string; description: string; level: number; status: LeveledReferenceDto["status"] }>,
  ) => Promise<LeveledReferenceDto>;
  remove: (id: string) => Promise<void>;
}

/** Sprint 24 (L1/L2/L3) — lets Support Levels reuse this panel with its own `SUPPORT_LEVEL_*` permission set instead of `CONFIG_*`, without touching the Priorities/Severities call sites that don't pass this prop. */
export interface LeveledReferencePermissionCodes {
  create: string;
  update: string;
  delete: string;
}

/**
 * Priorities (PRD §11) and Severities (§12) are the same shape — same
 * columns, same create form, same generic backend service — so this one
 * component renders both tabs, parameterized by which service/labels to
 * use, instead of two near-identical files. Sprint 24 reuses it a third
 * time for Support Levels (structurally identical: id/name/code/
 * description/level/status), via the `permissions` prop below.
 */
export function LeveledReferencePanel({
  service,
  label,
  newLabel,
  noun,
  permissions,
}: {
  service: LeveledReferenceService;
  label: string;
  newLabel: string;
  noun: string;
  /** Defaults to the original `CONFIG_*` codes so Priorities/Severities are unaffected. */
  permissions?: LeveledReferencePermissionCodes;
}) {
  const perms = permissions ?? { create: "CONFIG_CREATE", update: "CONFIG_UPDATE", delete: "CONFIG_DELETE" };
  const canCreate = usePermission(perms.create);
  const canUpdate = usePermission(perms.update);
  const canDelete = usePermission(perms.delete);
  const { setPage, pageSize, setPageSize, search, setSearch, result, loading, reload, toast } = useReferenceDataCrud(
    service,
    10,
    `Failed to load ${label.toLowerCase()}`,
  );

  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<LeveledReferenceDto | null>(null);
  const [editing, setEditing] = useState<LeveledReferenceDto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<LeveledReferenceDto | null>(null);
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
      await service.create({ ...values, level: Number(values.level) });
      toast.show("success", `${values.name} was created`);
      setShowCreate(false);
      reset();
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, `Failed to create ${noun}`));
    }
  };

  const openEdit = (item: LeveledReferenceDto) => {
    setEditing(item);
    resetEdit({ name: item.name, code: item.code, level: String(item.level), description: item.description ?? "" });
  };

  const onEdit = async (values: EditForm) => {
    if (!editing) return;
    try {
      await service.update(editing.id, { ...values, level: Number(values.level) });
      toast.show("success", `${values.name} was updated`);
      setEditing(null);
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, `Failed to update ${noun}`));
    }
  };

  const toggleStatus = async (item: LeveledReferenceDto) => {
    setActing(true);
    try {
      await service.update(item.id, { status: item.status === "active" ? "inactive" : "active" });
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, `Failed to update ${noun}`));
    } finally {
      setActing(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setActing(true);
    try {
      await service.remove(pendingDelete.id);
      toast.show("success", `${pendingDelete.name} was deleted`);
      setPendingDelete(null);
      void reload();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, `Failed to delete ${noun}`));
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
            placeholder="Search by name or code"
            className="w-full rounded-md border border-dark-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
          />
        </div>
        {canCreate && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="size-4" /> {newLabel}
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th className="px-4 py-3 font-medium">Code</th>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Level</th>
              <th className="px-4 py-3 font-medium">Description</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={6} />
            ) : result && result.items.length > 0 ? (
              result.items.map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-3 font-mono text-xs text-dark-600 dark:text-dark-300">{item.code}</td>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">{item.name}</td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{item.level}</td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{item.description ?? "—"}</td>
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
                <td colSpan={6} className="px-4 py-8 text-center text-dark-500 dark:text-dark-400">
                  No {label.toLowerCase()} found.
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
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">{newLabel}</h2>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex flex-col gap-4" noValidate>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Code" error={errors.code?.message} {...register("code")} />
                <FormField label="Level" type="number" error={errors.level?.message} {...register("level")} />
              </div>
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
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit {noun}</h2>
            <form onSubmit={handleEditSubmit(onEdit)} className="mt-4 flex flex-col gap-4" noValidate>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Code" error={editErrors.code?.message} {...registerEdit("code")} />
                <FormField label="Level" type="number" error={editErrors.level?.message} {...registerEdit("level")} />
              </div>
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
                { label: "Code", value: viewing.code },
                { label: "Level", value: viewing.level },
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
        title={`Delete ${noun}`}
        description={pendingDelete ? `This permanently deletes "${pendingDelete.name}". This can't be undone.` : ""}
        loading={acting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
