import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Pencil, Plus, Power, Search, Trash2, UserPlus, Users, X } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { FormField } from "../../../components/ui/FormField";
import { Pagination } from "../../../components/ui/Pagination";
import { ConfirmDeleteModal } from "../../../components/ui/ConfirmDeleteModal";
import { SkeletonTableRows } from "../../../components/ui/Skeleton";
import { useToast } from "../../../components/ui/Toast";
import { getApiErrorMessage } from "../../../services/api";
import { supportGroupsService } from "../../../services/supportGroups.service";
import { supportLevelsService } from "../../../services/supportLevels.service";
import { usePermission } from "../../../store/auth.store";
import type { PaginatedResult } from "../../../types/user";
import type { LeveledReferenceDto } from "../../../types/config";
import type { SupportGroupAssignableUserDto, SupportGroupDetailDto, SupportGroupDto } from "../../../types/supportGroup";

const DEFAULT_PAGE_SIZE = 10;

const groupFormSchema = z.object({
  name: z.string().min(1, "Required").max(150),
  description: z.string().max(500).optional(),
  supportLevelId: z.string().min(1, "Required"),
});
type GroupForm = z.infer<typeof groupFormSchema>;

const memberFormSchema = z.object({
  userId: z.string().min(1, "Required"),
  role: z.enum(["member", "lead"]),
});
type MemberForm = z.infer<typeof memberFormSchema>;

/**
 * Sprint 24 (L1/L2/L3) — Support Groups admin UI, following
 * BusinessCalendarsPage.tsx's exact template (Sprint 20 precedent): list +
 * search, create modal, edit modal, and a "manage" modal that fetches the
 * detail (including its member roster) and edits the sub-resource
 * (members) inline, add/remove, without leaving the modal.
 */
export function SupportGroupsPanel() {
  const toast = useToast();
  const canCreate = usePermission("SUPPORT_GROUP_CREATE");
  const canUpdate = usePermission("SUPPORT_GROUP_UPDATE");
  const canDelete = usePermission("SUPPORT_GROUP_DELETE");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<PaginatedResult<SupportGroupDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [levels, setLevels] = useState<LeveledReferenceDto[]>([]);

  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<SupportGroupDto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<SupportGroupDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [managing, setManaging] = useState<SupportGroupDetailDto | null>(null);
  const [managingLoading, setManagingLoading] = useState(false);
  const [assignableUsers, setAssignableUsers] = useState<SupportGroupAssignableUserDto[]>([]);
  const [addingMember, setAddingMember] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await supportGroupsService.list({ page, pageSize, sortBy: "name", sortDir: "ASC", search: search || undefined });
      setResult(data);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load support groups"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, pageSize, search]);

  useEffect(() => {
    supportLevelsService
      .list({ page: 1, pageSize: 100, sortBy: "level", sortDir: "ASC" })
      .then((res) => setLevels(res.items.filter((l) => l.status === "active")))
      .catch(() => setLevels([]));
  }, []);

  const handlePageSizeChange = (size: number) => {
    setPage(1);
    setPageSize(size);
  };

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<GroupForm>({ resolver: zodResolver(groupFormSchema) });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    formState: { errors: editErrors, isSubmitting: isEditSubmitting },
  } = useForm<GroupForm>({ resolver: zodResolver(groupFormSchema) });

  const {
    register: registerMember,
    handleSubmit: handleMemberSubmit,
    reset: resetMember,
    formState: { errors: memberErrors },
  } = useForm<MemberForm>({ resolver: zodResolver(memberFormSchema), defaultValues: { role: "member" } });

  const onCreate = async (values: GroupForm) => {
    try {
      await supportGroupsService.create(values);
      toast.show("success", `${values.name} was created`);
      setShowCreate(false);
      reset();
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create support group"));
    }
  };

  const openEdit = (group: SupportGroupDto) => {
    setEditing(group);
    resetEdit({ name: group.name, description: group.description ?? "", supportLevelId: group.supportLevelId });
  };

  const onEdit = async (values: GroupForm) => {
    if (!editing) return;
    try {
      await supportGroupsService.update(editing.id, values);
      toast.show("success", `${values.name} was updated`);
      setEditing(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update support group"));
    }
  };

  const toggleStatus = async (group: SupportGroupDto) => {
    try {
      await supportGroupsService.update(group.id, { status: group.status === "active" ? "inactive" : "active" });
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update support group"));
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await supportGroupsService.remove(pendingDelete.id);
      toast.show("success", `${pendingDelete.name} was deleted`);
      setPendingDelete(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete support group"));
    } finally {
      setDeleting(false);
    }
  };

  const openManage = async (group: SupportGroupDto) => {
    setManagingLoading(true);
    try {
      const [detail, users] = await Promise.all([supportGroupsService.getById(group.id), supportGroupsService.listAssignableUsers()]);
      setManaging(detail);
      setAssignableUsers(users);
      resetMember({ userId: "", role: "member" });
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load this group's members"));
    } finally {
      setManagingLoading(false);
    }
  };

  const onAddMember = async (values: MemberForm) => {
    if (!managing) return;
    setAddingMember(true);
    try {
      const member = await supportGroupsService.addMember(managing.id, values);
      setManaging({ ...managing, members: [...managing.members, member], memberCount: managing.memberCount + 1 });
      resetMember({ userId: "", role: "member" });
      toast.show("success", `${member.userName} added to ${managing.name}`);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to add member"));
    } finally {
      setAddingMember(false);
    }
  };

  const removeMember = async (memberId: string) => {
    if (!managing) return;
    try {
      await supportGroupsService.removeMember(managing.id, memberId);
      setManaging({ ...managing, members: managing.members.filter((m) => m.id !== memberId), memberCount: Math.max(0, managing.memberCount - 1) });
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to remove member"));
    }
  };

  // Candidates exclude anyone already on this group's roster.
  const memberCandidates = assignableUsers.filter((u) => !managing?.members.some((m) => m.userId === u.id));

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
            <Plus className="size-4" /> New group
          </Button>
        )}
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Support level</th>
              <th className="px-4 py-3 font-medium">Members</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={5} />
            ) : result && result.items.length > 0 ? (
              result.items.map((group) => (
                <tr key={group.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">{group.name}</td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">
                    {group.supportLevelName} ({group.supportLevelCode})
                  </td>
                  <td className="px-4 py-3 text-dark-600 dark:text-dark-300">{group.memberCount}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        group.status === "active"
                          ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                          : "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300"
                      }`}
                    >
                      {group.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        onClick={() => openManage(group)}
                        className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                        title={`${canUpdate ? "Manage" : "View"} ${group.name}'s members`}
                        aria-label={`${canUpdate ? "Manage" : "View"} ${group.name}'s members`}
                      >
                        <Users className="size-4" />
                      </button>
                      {canUpdate && (
                        <button
                          onClick={() => openEdit(group)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={`Edit ${group.name}`}
                          aria-label={`Edit ${group.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                      )}
                      {canUpdate && (
                        <button
                          onClick={() => void toggleStatus(group)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={group.status === "active" ? `Deactivate ${group.name}` : `Activate ${group.name}`}
                          aria-label={group.status === "active" ? `Deactivate ${group.name}` : `Activate ${group.name}`}
                        >
                          <Power className="size-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => setPendingDelete(group)}
                          className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                          title={`Delete ${group.name}`}
                          aria-label={`Delete ${group.name}`}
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
                  No support groups found.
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
            onPageSizeChange={handlePageSizeChange}
          />
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">New support group</h2>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={errors.name?.message} {...register("name")} />
              <FormField label="Description" error={errors.description?.message} {...register("description")} />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Support level</label>
                <select
                  {...register("supportLevelId")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  <option value="">Select a level…</option>
                  {levels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.code})
                    </option>
                  ))}
                </select>
                {errors.supportLevelId && <p className="text-sm text-red-600 dark:text-red-400">{errors.supportLevelId.message}</p>}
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
                  Create group
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit support group</h2>
            <form onSubmit={handleEditSubmit(onEdit)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={editErrors.name?.message} {...registerEdit("name")} />
              <FormField label="Description" error={editErrors.description?.message} {...registerEdit("description")} />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Support level</label>
                <select
                  {...registerEdit("supportLevelId")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                >
                  {levels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.code})
                    </option>
                  ))}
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

      {(managing || managingLoading) && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="size-5 text-brand-600 dark:text-brand-400" aria-hidden />
                <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">
                  {managing ? `${managing.name} — members` : "Loading…"}
                </h2>
              </div>
              <button
                onClick={() => setManaging(null)}
                className="text-dark-400 hover:text-dark-600 dark:hover:text-dark-200"
                aria-label="Close"
              >
                <X className="size-5" />
              </button>
            </div>

            {managingLoading || !managing ? (
              <div className="mt-4 flex flex-col gap-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="h-8 w-full animate-pulse rounded bg-dark-100 dark:bg-dark-700" />
                ))}
              </div>
            ) : (
              <div className="mt-4 flex-1 overflow-y-auto pr-1">
                <p className="text-sm text-dark-500 dark:text-dark-400">
                  {managing.supportLevelName} ({managing.supportLevelCode})
                </p>
                <div className="mt-3 flex flex-col gap-1">
                  {managing.members.length === 0 && <p className="text-sm text-dark-500 dark:text-dark-400">No members yet.</p>}
                  {managing.members.map((m) => (
                    <div key={m.id} className="flex items-center justify-between rounded-md border border-dark-100 px-3 py-2 text-sm dark:border-dark-700">
                      <span className="text-dark-700 dark:text-dark-200">
                        {m.userName} <span className="text-dark-400">({m.userEmail})</span>
                        {m.role === "lead" && (
                          <span className="ml-2 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-950 dark:text-brand-300">
                            Lead
                          </span>
                        )}
                      </span>
                      {canUpdate && (
                        <button
                          onClick={() => removeMember(m.id)}
                          className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                          title={`Remove ${m.userName}`}
                          aria-label={`Remove ${m.userName}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {canUpdate && (
                  <form onSubmit={handleMemberSubmit(onAddMember)} className="mt-3 flex flex-wrap items-end gap-2" noValidate>
                    <div className="min-w-48 flex-1">
                      <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Member</label>
                      <select
                        {...registerMember("userId")}
                        className="mt-1 w-full rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                      >
                        <option value="">Select a user…</option>
                        {memberCandidates.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.roleName})
                          </option>
                        ))}
                      </select>
                      {memberErrors.userId && <p className="text-sm text-red-600 dark:text-red-400">{memberErrors.userId.message}</p>}
                    </div>
                    <div className="w-32">
                      <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Role</label>
                      <select
                        {...registerMember("role")}
                        className="mt-1 w-full rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                      >
                        <option value="member">Member</option>
                        <option value="lead">Lead</option>
                      </select>
                    </div>
                    <Button type="submit" variant="secondary" loading={addingMember} disabledReason={memberCandidates.length === 0 ? "No candidates left" : undefined}>
                      <UserPlus className="size-4" /> Add member
                    </Button>
                  </form>
                )}
              </div>
            )}

            <div className="mt-4 flex justify-end border-t border-dark-100 pt-4 dark:border-dark-700">
              <Button variant="secondary" onClick={() => setManaging(null)}>
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="Delete support group"
        description={pendingDelete ? `This permanently deletes "${pendingDelete.name}". This can't be undone.` : ""}
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
