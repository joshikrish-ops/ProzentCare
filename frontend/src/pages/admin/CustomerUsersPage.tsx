import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft, Eye, KeyRound, Lock, LockOpen, Mail, Pencil, Plus, Power, Search, Trash2 } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { Pagination } from "../../components/ui/Pagination";
import { ConfirmDeleteModal } from "../../components/ui/ConfirmDeleteModal";
import { ViewDetailsModal } from "../../components/ui/ViewDetailsModal";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { customerUsersService } from "../../services/customerUsers.service";
import { customersService } from "../../services/customers.service";
import type { PaginatedResult } from "../../types/user";
import type { CustomerDto } from "../../types/customer";
import type { TenantUserDto } from "../../types/tenantUser";
import { getApiErrorMessage } from "../../services/api";
import { usePermission } from "../../store/auth.store";

/**
 * Round-3 gap-fix — `password` is required only when `sendInvite` is off,
 * mirroring UsersPage.tsx's own invite-checkbox pattern; inviting instead
 * sends an account-setup link with no password entered here at all.
 */
const createTenantUserSchema = z
  .object({
    firstName: z.string().min(1, "Required"),
    lastName: z.string().min(1, "Required"),
    email: z.string().email("Enter a valid email"),
    role: z.enum(["customer_admin", "customer_user"]),
    sendInvite: z.boolean(),
    password: z.string().optional(),
  })
  .superRefine((values, ctx) => {
    if (values.sendInvite) return;
    if (!values.password || values.password.length < 8) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["password"], message: "At least 8 characters" });
    } else if (!/[A-Z]/.test(values.password)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["password"], message: "Needs an uppercase letter" });
    } else if (!/[0-9]/.test(values.password)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ["password"], message: "Needs a number" });
    }
  });
type CreateTenantUserForm = z.infer<typeof createTenantUserSchema>;

const editTenantUserSchema = z.object({
  firstName: z.string().min(1, "Required"),
  lastName: z.string().min(1, "Required"),
  phone: z.string().optional(),
  role: z.enum(["customer_admin", "customer_user"]),
});
type EditTenantUserForm = z.infer<typeof editTenantUserSchema>;

const DEFAULT_PAGE_SIZE = 10;
const ROLE_LABELS: Record<TenantUserDto["role"], string> = {
  customer_admin: "Customer Administrator",
  customer_user: "Customer User",
};
const STATUS_BADGE: Record<TenantUserDto["status"], string> = {
  active: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  inactive: "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300",
  locked: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
  pending: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
};

export function CustomerUsersPage() {
  const { customerId } = useParams<{ customerId: string }>();
  const toast = useToast();
  const canCreate = usePermission("CUSTOMER_USER_CREATE");
  const canUpdate = usePermission("CUSTOMER_USER_UPDATE");
  const canDelete = usePermission("CUSTOMER_USER_DELETE");

  const [customer, setCustomer] = useState<CustomerDto | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<PaginatedResult<TenantUserDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<TenantUserDto | null>(null);
  const [editing, setEditing] = useState<TenantUserDto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TenantUserDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [acting, setActing] = useState<string | null>(null);

  const load = async () => {
    if (!customerId) return;
    setLoading(true);
    try {
      const data = await customerUsersService.list(customerId, {
        page,
        pageSize,
        sortBy: "createdAt",
        sortDir: "DESC",
        search: search || undefined,
      });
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
  }, [page, pageSize, search, customerId]);

  const handlePageSizeChange = (size: number) => {
    setPage(1);
    setPageSize(size);
  };

  useEffect(() => {
    if (customerId) void customersService.getById(customerId).then(setCustomer).catch(() => undefined);
  }, [customerId]);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<CreateTenantUserForm>({ resolver: zodResolver(createTenantUserSchema), defaultValues: { sendInvite: false } });
  const sendInvite = watch("sendInvite");

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    formState: { errors: editErrors, isSubmitting: isEditSubmitting },
  } = useForm<EditTenantUserForm>({ resolver: zodResolver(editTenantUserSchema) });

  const openEdit = (user: TenantUserDto) => {
    setEditing(user);
    resetEdit({ firstName: user.firstName, lastName: user.lastName, phone: user.phone ?? "", role: user.role });
  };

  const onEdit = async (values: EditTenantUserForm) => {
    if (!editing || !customerId) return;
    try {
      await customerUsersService.update(customerId, editing.id, values);
      toast.show("success", `${values.firstName} ${values.lastName} was updated`);
      setEditing(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update user"));
    }
  };

  const onCreate = async (values: CreateTenantUserForm) => {
    if (!customerId) return;
    try {
      await customerUsersService.create(customerId, {
        firstName: values.firstName,
        lastName: values.lastName,
        email: values.email,
        role: values.role,
        password: values.sendInvite ? undefined : values.password,
      });
      toast.show(
        "success",
        values.sendInvite ? `An account-setup email was sent to ${values.email}` : `${values.firstName} ${values.lastName} was created`,
      );
      setShowCreate(false);
      reset({ sendInvite: false });
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create user"));
    }
  };

  /** PRD gap-fix (§7) — activate/deactivate/lock/unlock; unlocking also clears the failed-attempt counter (backend customer-users.service.ts's updateStatus). */
  const setStatus = async (user: TenantUserDto, status: TenantUserDto["status"]) => {
    if (!customerId) return;
    setActing(user.id);
    try {
      await customerUsersService.updateStatus(customerId, user.id, status);
      toast.show("success", `${user.firstName} ${user.lastName} is now ${status}`);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to change this user's status"));
    } finally {
      setActing(null);
    }
  };

  /** Round-3 gap-fix — re-send the account-setup email for a still-"pending" customer user. */
  const resendInvite = async (user: TenantUserDto) => {
    if (!customerId) return;
    setActing(user.id);
    try {
      await customerUsersService.resendInvite(customerId, user.id);
      toast.show("success", `A new setup link was sent to ${user.email}`);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to resend the setup email"));
    } finally {
      setActing(null);
    }
  };

  /** Round-2 gap-fix (§26.3 "Reset Password") — force a reset-password email for this customer user. */
  const resetPassword = async (user: TenantUserDto) => {
    if (!customerId) return;
    setActing(user.id);
    try {
      await customerUsersService.resetPassword(customerId, user.id);
      toast.show("success", `A password-reset email was sent to ${user.email}`);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to send the password-reset email"));
    } finally {
      setActing(null);
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete || !customerId) return;
    setDeleting(true);
    try {
      await customerUsersService.remove(customerId, pendingDelete.id);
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
      title={customer ? `${customer.name} — Users` : "Customer users"}
      subtitle="Customer Administrator and Customer User accounts, isolated in this customer's own tenant store"
      actions={
        canCreate && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="size-4" /> New user
          </Button>
        )
      }
    >
      <Link
        to="/admin/customers"
        className="mb-4 inline-flex items-center gap-1.5 text-sm text-dark-500 hover:text-dark-900 dark:text-dark-400 dark:hover:text-dark-50"
      >
        <ArrowLeft className="size-4" /> Back to customers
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
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={6} />
            ) : result && result.items.length > 0 ? (
              result.items.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">
                    {u.firstName} {u.lastName}
                  </td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{u.email}</td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{ROLE_LABELS[u.role]}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE[u.status]}`}>{u.status}</span>
                  </td>
                  <td className="px-4 py-3 text-dark-500 dark:text-dark-400">
                    {u.lastLogin ? new Date(u.lastLogin).toLocaleString() : "Never"}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        onClick={() => setViewing(u)}
                        className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                        aria-label={`View ${u.firstName} ${u.lastName}`}
                      >
                        <Eye className="size-4" />
                      </button>
                      {canUpdate && (
                        <button
                          onClick={() => openEdit(u)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          aria-label={`Edit ${u.firstName} ${u.lastName}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                      )}
                      {canUpdate && u.status === "pending" && (
                        <button
                          onClick={() => resendInvite(u)}
                          disabled={acting === u.id}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          aria-label={`Resend setup email to ${u.firstName} ${u.lastName}`}
                        >
                          <Mail className="size-4" />
                        </button>
                      )}
                      {/* Round-2 gap-fix (§26.3 "Reset Password") — parity with the vendor Users page's same action; not applicable to a still-"pending" user. */}
                      {canUpdate && u.status !== "pending" && (
                        <button
                          onClick={() => resetPassword(u)}
                          disabled={acting === u.id}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          aria-label={`Send password-reset email to ${u.firstName} ${u.lastName}`}
                        >
                          <KeyRound className="size-4" />
                        </button>
                      )}
                      {canUpdate && u.status === "locked" && (
                        <button
                          onClick={() => setStatus(u, "active")}
                          disabled={acting === u.id}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          aria-label={`Unlock ${u.firstName} ${u.lastName}`}
                        >
                          <LockOpen className="size-4" />
                        </button>
                      )}
                      {canUpdate && (u.status === "active" || u.status === "inactive") && (
                        <button
                          onClick={() => setStatus(u, u.status === "active" ? "inactive" : "active")}
                          disabled={acting === u.id}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          aria-label={u.status === "active" ? `Deactivate ${u.firstName} ${u.lastName}` : `Activate ${u.firstName} ${u.lastName}`}
                        >
                          <Power className="size-4" />
                        </button>
                      )}
                      {canUpdate && u.status === "active" && (
                        <button
                          onClick={() => setStatus(u, "locked")}
                          disabled={acting === u.id}
                          className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                          aria-label={`Lock ${u.firstName} ${u.lastName}`}
                        >
                          <Lock className="size-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => setPendingDelete(u)}
                          className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                          aria-label={`Delete ${u.firstName} ${u.lastName}`}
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
                  No users found for this customer yet.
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
                  {...register("role")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  <option value="customer_user">Customer User</option>
                  <option value="customer_admin">Customer Administrator</option>
                </select>
              </div>
              <label className="flex items-center gap-2 text-sm text-dark-700 dark:text-dark-200">
                <input type="checkbox" {...register("sendInvite")} className="size-4 rounded border-dark-300" />
                Email them an account-setup link instead of setting a password now
              </label>
              {!sendInvite && (
                <FormField
                  label="Temporary password"
                  type="password"
                  hint="At least 8 characters, one uppercase letter, one number"
                  error={errors.password?.message}
                  {...register("password")}
                />
              )}
              <div className="mt-2 flex justify-end gap-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowCreate(false);
                    reset({ sendInvite: false });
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

      {editing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit user</h2>
            <form onSubmit={handleEditSubmit(onEdit)} className="mt-4 flex flex-col gap-4" noValidate>
              <div className="grid grid-cols-2 gap-3">
                <FormField label="First name" error={editErrors.firstName?.message} {...registerEdit("firstName")} />
                <FormField label="Last name" error={editErrors.lastName?.message} {...registerEdit("lastName")} />
              </div>
              <FormField label="Phone" error={editErrors.phone?.message} {...registerEdit("phone")} />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Role</label>
                <select
                  {...registerEdit("role")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  <option value="customer_user">Customer User</option>
                  <option value="customer_admin">Customer Administrator</option>
                </select>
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
        title={viewing ? `${viewing.firstName} ${viewing.lastName}` : ""}
        onClose={() => setViewing(null)}
        fields={
          viewing
            ? [
                { label: "First name", value: viewing.firstName },
                { label: "Last name", value: viewing.lastName },
                { label: "Email", value: viewing.email },
                { label: "Phone", value: viewing.phone },
                { label: "Role", value: ROLE_LABELS[viewing.role] },
                { label: "Status", value: viewing.status },
                ...(viewing.status === "locked" && viewing.lockedAt ? [{ label: "Locked since", value: new Date(viewing.lockedAt).toLocaleString() }] : []),
                { label: "Last login", value: viewing.lastLogin ? new Date(viewing.lastLogin).toLocaleString() : "Never" },
                { label: "Created", value: new Date(viewing.createdAt).toLocaleString() },
                { label: "Updated", value: new Date(viewing.updatedAt).toLocaleString() },
              ]
            : []
        }
      />

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="Delete user"
        description={
          pendingDelete ? `This permanently deletes ${pendingDelete.firstName} ${pendingDelete.lastName}'s account. This can't be undone.` : ""
        }
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppLayout>
  );
}
