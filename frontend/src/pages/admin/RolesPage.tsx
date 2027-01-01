import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { KeyRound, Lock, Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { ConfirmDeleteModal } from "../../components/ui/ConfirmDeleteModal";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { rolesService } from "../../services/roles.service";
import type { PermissionDto, RoleDto } from "../../types/role";
import { getApiErrorMessage } from "../../services/api";
import { usePermission } from "../../store/auth.store";

/** Mirrors backend/src/modules/roles/roles.service.ts's SUPER_ADMIN_ROLE_NAME — that role's permission set is fixed at every permission that exists and can't be edited through this screen either. */
const SUPER_ADMIN_ROLE_NAME = "Super Administrator";

const roleFormSchema = z.object({
  name: z.string().min(1, "Required").max(100),
  description: z.string().max(500).optional(),
});
type RoleForm = z.infer<typeof roleFormSchema>;

export function RolesPage() {
  const toast = useToast();
  const canCreate = usePermission("ROLE_CREATE");
  const canUpdate = usePermission("ROLE_UPDATE");
  const canDelete = usePermission("ROLE_DELETE");

  const [roles, setRoles] = useState<RoleDto[]>([]);
  const [allPermissions, setAllPermissions] = useState<PermissionDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<RoleDto | null>(null);
  const [managing, setManaging] = useState<RoleDto | null>(null);
  const [managingLoading, setManagingLoading] = useState(false);
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<Set<string>>(new Set());
  const [savingPermissions, setSavingPermissions] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<RoleDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [roleList, permissionList] = await Promise.all([rolesService.list(), rolesService.listPermissions()]);
      setRoles(roleList);
      setAllPermissions(permissionList);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load roles"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const permissionsByModule = useMemo(() => {
    const groups = new Map<string, PermissionDto[]>();
    for (const p of allPermissions) {
      const list = groups.get(p.module) ?? [];
      list.push(p);
      groups.set(p.module, list);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [allPermissions]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RoleForm>({ resolver: zodResolver(roleFormSchema) });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    formState: { errors: editErrors, isSubmitting: isEditSubmitting },
  } = useForm<RoleForm>({ resolver: zodResolver(roleFormSchema) });

  const onCreate = async (values: RoleForm) => {
    try {
      await rolesService.create({ name: values.name, description: values.description });
      toast.show("success", `${values.name} was created`);
      setShowCreate(false);
      reset();
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create role"));
    }
  };

  const openEdit = (role: RoleDto) => {
    setEditing(role);
    resetEdit({ name: role.name, description: role.description ?? "" });
  };

  const onEdit = async (values: RoleForm) => {
    if (!editing) return;
    try {
      await rolesService.update(editing.id, values);
      toast.show("success", `${values.name} was updated`);
      setEditing(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update role"));
    }
  };

  const openManage = async (role: RoleDto) => {
    setManaging(role);
    setManagingLoading(true);
    try {
      const detail = await rolesService.getById(role.id);
      setSelectedPermissionIds(new Set(detail.permissionIds));
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load this role's permissions"));
      setManaging(null);
    } finally {
      setManagingLoading(false);
    }
  };

  const isSuperAdminLocked = managing?.name === SUPER_ADMIN_ROLE_NAME;

  const togglePermission = (id: string) => {
    setSelectedPermissionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleModule = (modulePermissions: PermissionDto[], checked: boolean) => {
    setSelectedPermissionIds((prev) => {
      const next = new Set(prev);
      for (const p of modulePermissions) {
        if (checked) next.add(p.id);
        else next.delete(p.id);
      }
      return next;
    });
  };

  const saveManagePermissions = async () => {
    if (!managing) return;
    setSavingPermissions(true);
    try {
      await rolesService.updatePermissions(managing.id, Array.from(selectedPermissionIds));
      toast.show("success", `Permissions updated for ${managing.name}`);
      setManaging(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update permissions"));
    } finally {
      setSavingPermissions(false);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await rolesService.remove(pendingDelete.id);
      toast.show("success", `${pendingDelete.name} was deleted`);
      setPendingDelete(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete role"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppLayout
      title="Roles"
      subtitle="Control which permissions each role grants — built-in roles can't be renamed or deleted, and Super Administrator always holds every permission"
      actions={
        canCreate && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="size-4" /> New role
          </Button>
        )
      }
    >
      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Description</th>
              <th className="px-4 py-3 font-medium">Permissions</th>
              <th className="px-4 py-3 font-medium">Users</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={6} columns={5} />
            ) : roles.length > 0 ? (
              roles.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">
                    <div className="flex items-center gap-2">
                      {r.name}
                      {r.isSystem && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-dark-100 px-2 py-0.5 text-xs font-medium text-dark-600 dark:bg-dark-800 dark:text-dark-300"
                          title="Built-in role — can't be renamed or deleted"
                        >
                          <Lock className="size-3" /> Built-in
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 text-dark-600 dark:text-dark-300">{r.description || "—"}</td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">
                    {r.name === SUPER_ADMIN_ROLE_NAME ? "All" : r.permissionCount}
                  </td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{r.userCount}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        onClick={() => openManage(r)}
                        className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                        title={`${canUpdate ? "Manage" : "View"} permissions for ${r.name}`}
                        aria-label={`${canUpdate ? "Manage" : "View"} permissions for ${r.name}`}
                      >
                        <KeyRound className="size-4" />
                      </button>
                      {canUpdate && !r.isSystem && (
                        <button
                          onClick={() => openEdit(r)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={`Edit ${r.name}`}
                          aria-label={`Edit ${r.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                      )}
                      {canDelete && !r.isSystem && (
                        <button
                          onClick={() => setPendingDelete(r)}
                          className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                          title={`Delete ${r.name}`}
                          aria-label={`Delete ${r.name}`}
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
                  No roles found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">New role</h2>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={errors.name?.message} {...register("name")} />
              <FormField label="Description" error={errors.description?.message} {...register("description")} />
              <p className="text-sm text-dark-500 dark:text-dark-400">
                You can grant permissions to this role once it's created.
              </p>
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
                  Create role
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit role</h2>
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

      {managing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <div className="flex items-center gap-2">
              <ShieldCheck className="size-5 text-brand-600 dark:text-brand-400" aria-hidden />
              <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">{managing.name} — permissions</h2>
            </div>

            {isSuperAdminLocked && (
              <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                Super Administrator always holds every permission that exists and can't be edited here.
              </p>
            )}
            {!isSuperAdminLocked && !canUpdate && (
              <p className="mt-2 text-sm text-dark-500 dark:text-dark-400">You don't have permission to change what this role grants.</p>
            )}

            <div className="mt-4 flex-1 overflow-y-auto pr-1">
              {managingLoading ? (
                <div className="flex flex-col gap-2">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="h-5 w-full animate-pulse rounded bg-dark-100 dark:bg-dark-700" />
                  ))}
                </div>
              ) : (
                permissionsByModule.map(([module, permissions]) => {
                  const allChecked = permissions.every((p) => selectedPermissionIds.has(p.id) || isSuperAdminLocked);
                  const someChecked = permissions.some((p) => selectedPermissionIds.has(p.id));
                  const editable = canUpdate && !isSuperAdminLocked;
                  return (
                    <div key={module} className="mb-4">
                      <label className="flex items-center gap-2 border-b border-dark-100 pb-1 text-sm font-semibold capitalize text-dark-700 dark:border-dark-700 dark:text-dark-200">
                        <input
                          type="checkbox"
                          className="size-4 rounded border-dark-300"
                          checked={isSuperAdminLocked || allChecked}
                          ref={(el) => {
                            if (el) el.indeterminate = !isSuperAdminLocked && !allChecked && someChecked;
                          }}
                          disabled={!editable}
                          onChange={(e) => toggleModule(permissions, e.target.checked)}
                        />
                        {module}
                      </label>
                      <div className="mt-1 grid grid-cols-1 gap-1 pl-6 sm:grid-cols-2">
                        {permissions.map((p) => (
                          <label key={p.id} className="flex items-center gap-2 text-sm text-dark-600 dark:text-dark-300">
                            <input
                              type="checkbox"
                              className="size-4 rounded border-dark-300"
                              checked={isSuperAdminLocked || selectedPermissionIds.has(p.id)}
                              disabled={!editable}
                              onChange={() => togglePermission(p.id)}
                            />
                            <span title={p.description ?? undefined}>{p.action}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-4 flex justify-end gap-2 border-t border-dark-100 pt-4 dark:border-dark-700">
              <Button variant="secondary" onClick={() => setManaging(null)}>
                {canUpdate && !isSuperAdminLocked ? "Cancel" : "Close"}
              </Button>
              {canUpdate && !isSuperAdminLocked && (
                <Button onClick={saveManagePermissions} loading={savingPermissions} disabled={managingLoading}>
                  Save permissions
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="Delete role"
        description={
          pendingDelete
            ? `This permanently deletes the "${pendingDelete.name}" role. This can't be undone.`
            : ""
        }
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppLayout>
  );
}
