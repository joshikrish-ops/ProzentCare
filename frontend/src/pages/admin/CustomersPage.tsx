import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, Pencil, Plus, Search, Trash2, Users as UsersIcon, Power } from "lucide-react";
import { Link } from "react-router-dom";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { Pagination } from "../../components/ui/Pagination";
import { ConfirmDeleteModal } from "../../components/ui/ConfirmDeleteModal";
import { ViewDetailsModal } from "../../components/ui/ViewDetailsModal";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { customersService } from "../../services/customers.service";
import type { PaginatedResult } from "../../types/user";
import type { CustomerDto } from "../../types/customer";
import { getApiErrorMessage } from "../../services/api";
import { usePermission } from "../../store/auth.store";

const createCustomerSchema = z.object({
  name: z.string().min(1, "Required"),
  code: z
    .string()
    .min(2, "At least 2 characters")
    .max(20, "At most 20 characters")
    .regex(/^[A-Za-z0-9_-]+$/, "Letters, numbers, underscores and hyphens only"),
  email: z.string().email("Enter a valid email"),
  country: z.string().optional(),
  timezone: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
});
type CreateCustomerForm = z.infer<typeof createCustomerSchema>;

const editCustomerSchema = z.object({
  name: z.string().min(1, "Required"),
  email: z.string().email("Enter a valid email"),
  country: z.string().optional(),
  timezone: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
});
type EditCustomerForm = z.infer<typeof editCustomerSchema>;

const DEFAULT_PAGE_SIZE = 10;

/** Deactivation is confirmed the same way a delete would be (dev-standards: "route it through the modal, not window.confirm()"); deleting is only ever offered for a customer whose tenant provisioning failed. */
type PendingAction = { customer: CustomerDto; kind: "deactivate" | "delete" } | null;

export function CustomersPage() {
  const toast = useToast();
  const canCreate = usePermission("CUSTOMER_CREATE");
  const canUpdate = usePermission("CUSTOMER_UPDATE");
  const canDelete = usePermission("CUSTOMER_DELETE");
  const canViewUsers = usePermission("CUSTOMER_USER_VIEW");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<PaginatedResult<CustomerDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [viewing, setViewing] = useState<CustomerDto | null>(null);
  const [editing, setEditing] = useState<CustomerDto | null>(null);
  const [pending, setPending] = useState<PendingAction>(null);
  const [acting, setActing] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await customersService.list({
        page,
        pageSize,
        sortBy: "createdAt",
        sortDir: "DESC",
        search: search || undefined,
      });
      setResult(data);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load customers"));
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
  } = useForm<CreateCustomerForm>({ resolver: zodResolver(createCustomerSchema) });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    formState: { errors: editErrors, isSubmitting: isEditSubmitting },
  } = useForm<EditCustomerForm>({ resolver: zodResolver(editCustomerSchema) });

  const openEdit = (customer: CustomerDto) => {
    setEditing(customer);
    resetEdit({
      name: customer.name,
      email: customer.email,
      country: customer.country ?? "",
      timezone: customer.timezone ?? "",
      address: customer.address ?? "",
      phone: customer.phone ?? "",
    });
  };

  const onEdit = async (values: EditCustomerForm) => {
    if (!editing) return;
    try {
      await customersService.update(editing.id, values);
      toast.show("success", `${values.name} was updated`);
      setEditing(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update customer"));
    }
  };

  const onCreate = async (values: CreateCustomerForm) => {
    try {
      const customer = await customersService.create(values);
      if (customer.provisioningStatus === "provisioned") {
        toast.show("success", `${values.name} was created and its tenant store is ready`);
      }
      setShowCreate(false);
      reset();
      void load();
    } catch (err) {
      // A provisioning failure still creates the customer row (visible in
      // the list as "failed"), so this toast is about the request itself,
      // not a sign nothing happened — see backend/customers.service.ts.
      toast.show("error", getApiErrorMessage(err, "Failed to create customer"));
      setShowCreate(false);
      reset();
      void load();
    }
  };

  const activate = async (customer: CustomerDto) => {
    setActing(true);
    try {
      await customersService.updateStatus(customer.id, "active");
      toast.show("success", `${customer.name} was activated`);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to activate customer"));
    } finally {
      setActing(false);
    }
  };

  const confirmPending = async () => {
    if (!pending) return;
    setActing(true);
    try {
      if (pending.kind === "deactivate") {
        await customersService.updateStatus(pending.customer.id, "inactive");
        toast.show("success", `${pending.customer.name} was deactivated`);
      } else {
        await customersService.remove(pending.customer.id);
        toast.show("success", `${pending.customer.name} was deleted`);
      }
      setPending(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, `Failed to ${pending.kind} customer`));
    } finally {
      setActing(false);
    }
  };

  return (
    <AppLayout
      title="Customers"
      subtitle="Organizations using ProzentServe — creating one provisions its own isolated tenant store"
      actions={
        canCreate && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="size-4" /> New customer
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
            placeholder="Search by name, code, or email"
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
              <th className="px-4 py-3 font-medium">Email</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Tenant store</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={6} />
            ) : result && result.items.length > 0 ? (
              result.items.map((c) => (
                <tr key={c.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">{c.name}</td>
                  <td className="px-4 py-3 font-mono text-xs text-dark-600 dark:text-dark-300">{c.code}</td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{c.email}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        c.status === "active"
                          ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                          : "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300"
                      }`}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        c.provisioningStatus === "provisioned"
                          ? "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                          : c.provisioningStatus === "failed"
                            ? "bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300"
                            : "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300"
                      }`}
                    >
                      {c.provisioningStatus}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <button
                          onClick={() => setViewing(c)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={`View ${c.name}`}
                          aria-label={`View ${c.name}`}
                        >
                          <Eye className="size-4" />
                        </button>
                        {canUpdate && (
                          <button
                            onClick={() => openEdit(c)}
                            className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                            title={`Edit ${c.name}`}
                            aria-label={`Edit ${c.name}`}
                          >
                            <Pencil className="size-4" />
                          </button>
                        )}
                        {canViewUsers && c.provisioningStatus === "provisioned" && (
                          <Link
                            to={`/admin/customers/${c.id}/users`}
                            className="flex items-center gap-1 text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                            title={`Manage ${c.name}'s users`}
                          >
                            <UsersIcon className="size-4" />
                          </Link>
                        )}
                        {canUpdate && (
                          <button
                            onClick={() =>
                              c.status === "active" ? setPending({ customer: c, kind: "deactivate" }) : void activate(c)
                            }
                            disabled={acting}
                            className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                            title={c.status === "active" ? `Deactivate ${c.name}` : `Activate ${c.name}`}
                            aria-label={c.status === "active" ? `Deactivate ${c.name}` : `Activate ${c.name}`}
                          >
                            <Power className="size-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => c.provisioningStatus === "failed" && setPending({ customer: c, kind: "delete" })}
                            disabled={c.provisioningStatus !== "failed"}
                            className="text-dark-400 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 dark:hover:text-red-400"
                            title={
                              c.provisioningStatus === "failed"
                                ? `Delete ${c.name}`
                                : "Only a customer whose tenant store failed to provision can be deleted — deactivate instead"
                            }
                            aria-label={`Delete ${c.name}`}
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
                  No customers found.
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
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">New customer</h2>
            <p className="mt-1 text-sm text-dark-500 dark:text-dark-400">
              Creates an isolated tenant store for this customer — this can take a few seconds.
            </p>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Customer name" error={errors.name?.message} {...register("name")} />
              <FormField
                label="Code"
                hint="Letters, numbers, underscores and hyphens — cannot be changed later"
                error={errors.code?.message}
                {...register("code")}
              />
              <FormField label="Email" type="email" error={errors.email?.message} {...register("email")} />
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Country" error={errors.country?.message} {...register("country")} />
                <FormField label="Time zone" error={errors.timezone?.message} {...register("timezone")} />
              </div>
              <FormField label="Phone" error={errors.phone?.message} {...register("phone")} />
              <FormField label="Address" error={errors.address?.message} {...register("address")} />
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
                  Create customer
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit customer</h2>
            <form onSubmit={handleEditSubmit(onEdit)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Customer name" error={editErrors.name?.message} {...registerEdit("name")} />
              <FormField label="Email" type="email" error={editErrors.email?.message} {...registerEdit("email")} />
              <div className="grid grid-cols-2 gap-3">
                <FormField label="Country" error={editErrors.country?.message} {...registerEdit("country")} />
                <FormField label="Time zone" error={editErrors.timezone?.message} {...registerEdit("timezone")} />
              </div>
              <FormField label="Phone" error={editErrors.phone?.message} {...registerEdit("phone")} />
              <FormField label="Address" error={editErrors.address?.message} {...registerEdit("address")} />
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
                { label: "Email", value: viewing.email },
                { label: "Phone", value: viewing.phone },
                { label: "Country", value: viewing.country },
                { label: "Time zone", value: viewing.timezone },
                { label: "Address", value: viewing.address },
                { label: "Status", value: viewing.status },
                { label: "Tenant store", value: viewing.provisioningStatus },
                { label: "Created", value: new Date(viewing.createdAt).toLocaleString() },
                { label: "Updated", value: new Date(viewing.updatedAt).toLocaleString() },
              ]
            : []
        }
      />

      <ConfirmDeleteModal
        open={Boolean(pending)}
        title={pending?.kind === "delete" ? "Delete customer" : "Deactivate customer"}
        confirmLabel={pending?.kind === "delete" ? "Delete" : "Deactivate"}
        description={
          pending?.kind === "delete"
            ? `${pending.customer.name}'s tenant store failed to provision and has no real data — this permanently removes the customer record. This can't be undone.`
            : pending
              ? `${pending.customer.name} and its users will no longer be able to use ProzentServe until reactivated.`
              : ""
        }
        loading={acting}
        onConfirm={confirmPending}
        onCancel={() => setPending(null)}
      />
    </AppLayout>
  );
}
