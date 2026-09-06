import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Plus, Search, Trash2 } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { Pagination } from "../../components/ui/Pagination";
import { ConfirmDeleteModal } from "../../components/ui/ConfirmDeleteModal";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { usersService, rolesService } from "../../services/users.service";
import type { PaginatedResult, Role, UserDto } from "../../types/user";
import { getApiErrorMessage } from "../../services/api";
import { usePermission } from "../../store/auth.store";

const createUserSchema = z.object({
  firstName: z.string().min(1, "Required"),
  lastName: z.string().min(1, "Required"),
  email: z.string().email("Enter a valid email"),
  roleId: z.string().min(1, "Select a role"),
  password: z
    .string()
    .min(8, "At least 8 characters")
    .regex(/[A-Z]/, "Needs an uppercase letter")
    .regex(/[0-9]/, "Needs a number"),
});
type CreateUserForm = z.infer<typeof createUserSchema>;

const PAGE_SIZE = 10;

export function UsersPage() {
  const toast = useToast();
  const canCreate = usePermission("USER_CREATE");
  const canDelete = usePermission("USER_DELETE");

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<PaginatedResult<UserDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [roles, setRoles] = useState<Role[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<UserDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await usersService.list({ page, pageSize: PAGE_SIZE, sortBy: "createdAt", sortDir: "DESC", search: search || undefined });
      setResult(data);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load users"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search]);

  useEffect(() => {
    if (canCreate) void rolesService.list().then(setRoles).catch(() => undefined);
  }, [canCreate]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateUserForm>({ resolver: zodResolver(createUserSchema) });

  const onCreate = async (values: CreateUserForm) => {
    try {
      await usersService.create(values);
      toast.show("success", `${values.firstName} ${values.lastName} was created`);
      setShowCreate(false);
      reset();
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create user"));
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await usersService.remove(pendingDelete.id);
      toast.show("success", `${pendingDelete.firstName} ${pendingDelete.lastName} was deleted`);
      setPendingDelete(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete user"));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppLayout
      title="Users"
      subtitle="Vendor-side accounts — Super Admin, Support Manager, Support Engineer, Read-Only"
      actions={
        canCreate && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="size-4" /> New user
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
            placeholder="Search by name or email"
            className="w-full rounded-md border border-dark-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Last login</th>
              {canDelete && <th className="px-4 py-3 font-medium" />}
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={canDelete ? 6 : 5} />
            ) : result && result.items.length > 0 ? (
              result.items.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">
                    {u.firstName} {u.lastName}
                  </td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{u.email}</td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{u.role.name}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        u.status === "active"
                          ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                          : "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300"
                      }`}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-dark-500 dark:text-dark-400">
                    {u.lastLogin ? new Date(u.lastLogin).toLocaleString() : "Never"}
                  </td>
                  {canDelete && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setPendingDelete(u)}
                        className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                        aria-label={`Delete ${u.firstName} ${u.lastName}`}
                      >
                        <Trash2 className="size-4" />
                      </button>
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={canDelete ? 6 : 5} className="px-4 py-8 text-center text-dark-500 dark:text-dark-400">
                  No users found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {result && result.total > 0 && (
          <Pagination page={result.page} pageSize={result.pageSize} total={result.total} totalPages={result.totalPages} onPageChange={setPage} />
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">New user</h2>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex flex-col gap-4" noValidate>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="First name" error={errors.firstName?.message} {...register("firstName")} />
                <FormField label="Last name" error={errors.lastName?.message} {...register("lastName")} />
              </div>
              <FormField label="Email" type="email" error={errors.email?.message} {...register("email")} />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Role</label>
                <select
                  {...register("roleId")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  <option value="">Select a role</option>
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
                {errors.roleId && <p className="text-sm text-red-600 dark:text-red-400">{errors.roleId.message}</p>}
              </div>
              <FormField
                label="Temporary password"
                type="password"
                hint="At least 8 characters, one uppercase letter, one number"
                error={errors.password?.message}
                {...register("password")}
              />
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
                  Create user
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="Delete user"
        description={pendingDelete ? `This permanently deletes ${pendingDelete.firstName} ${pendingDelete.lastName}'s account. This can't be undone.` : ""}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppLayout>
  );
}
