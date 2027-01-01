import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { CalendarDays, Pencil, Plus, Search, Star, Trash2, X } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { FormField } from "../../components/ui/FormField";
import { Pagination } from "../../components/ui/Pagination";
import { ConfirmDeleteModal } from "../../components/ui/ConfirmDeleteModal";
import { SkeletonTableRows } from "../../components/ui/Skeleton";
import { useToast } from "../../components/ui/Toast";
import { businessCalendarsService } from "../../services/businessCalendars.service";
import type { PaginatedResult } from "../../types/user";
import type { BusinessCalendarDetailDto, BusinessCalendarDto, BusinessCalendarHoursDto } from "../../types/businessCalendar";
import { getApiErrorMessage } from "../../services/api";
import { usePermission } from "../../store/auth.store";

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const DEFAULT_PAGE_SIZE = 10;

const calendarFormSchema = z.object({
  name: z.string().min(1, "Required").max(150),
  description: z.string().max(500).optional(),
  timezone: z.string().min(1, "Required"),
  isDefault: z.boolean().optional(),
});
type CalendarForm = z.infer<typeof calendarFormSchema>;

const holidayFormSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD"),
  name: z.string().min(1, "Required").max(150),
  startTime: z.string().optional(),
  endTime: z.string().optional(),
});
type HolidayForm = z.infer<typeof holidayFormSchema>;

/**
 * Phase 2 PRD — Business Calendar CRUD, development plan §2 Sprint 20.
 * No SLA due-date math happens here — this screen only manages the
 * calendars a policy version can reference; `businessHoursCalculator.ts`
 * (backend) is what Sprint 21's SLA Engine will actually call.
 */
export function BusinessCalendarsPage() {
  const toast = useToast();
  const canCreate = usePermission("CALENDAR_CREATE");
  const canUpdate = usePermission("CALENDAR_UPDATE");
  const canDelete = usePermission("CALENDAR_DELETE");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<PaginatedResult<BusinessCalendarDto> | null>(null);
  const [loading, setLoading] = useState(true);

  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<BusinessCalendarDto | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BusinessCalendarDto | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [managing, setManaging] = useState<BusinessCalendarDetailDto | null>(null);
  const [managingLoading, setManagingLoading] = useState(false);
  const [hoursDraft, setHoursDraft] = useState<BusinessCalendarHoursDto[]>([]);
  const [savingHours, setSavingHours] = useState(false);
  const [addingHoliday, setAddingHoliday] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await businessCalendarsService.list({
        page,
        pageSize,
        sortBy: "name",
        sortDir: "ASC",
        search: search || undefined,
      });
      setResult(data);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load business calendars"));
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
  } = useForm<CalendarForm>({ resolver: zodResolver(calendarFormSchema), defaultValues: { timezone: "UTC" } });

  const {
    register: registerEdit,
    handleSubmit: handleEditSubmit,
    reset: resetEdit,
    formState: { errors: editErrors, isSubmitting: isEditSubmitting },
  } = useForm<CalendarForm>({ resolver: zodResolver(calendarFormSchema) });

  const {
    register: registerHoliday,
    handleSubmit: handleHolidaySubmit,
    reset: resetHoliday,
    formState: { errors: holidayErrors },
  } = useForm<HolidayForm>({ resolver: zodResolver(holidayFormSchema) });

  const onCreate = async (values: CalendarForm) => {
    try {
      await businessCalendarsService.create(values);
      toast.show("success", `${values.name} was created`);
      setShowCreate(false);
      reset({ timezone: "UTC" });
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to create business calendar"));
    }
  };

  const openEdit = (calendar: BusinessCalendarDto) => {
    setEditing(calendar);
    resetEdit({
      name: calendar.name,
      description: calendar.description ?? "",
      timezone: calendar.timezone,
      isDefault: calendar.isDefault,
    });
  };

  const onEdit = async (values: CalendarForm) => {
    if (!editing) return;
    try {
      await businessCalendarsService.update(editing.id, values);
      toast.show("success", `${values.name} was updated`);
      setEditing(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update business calendar"));
    }
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await businessCalendarsService.remove(pendingDelete.id);
      toast.show("success", `${pendingDelete.name} was deleted`);
      setPendingDelete(null);
      void load();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete business calendar"));
    } finally {
      setDeleting(false);
    }
  };

  const openManage = async (calendar: BusinessCalendarDto) => {
    setManagingLoading(true);
    try {
      const detail = await businessCalendarsService.getById(calendar.id);
      setManaging(detail);
      setHoursDraft(detail.hours);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load this calendar's hours and holidays"));
    } finally {
      setManagingLoading(false);
    }
  };

  const updateHourRow = (dayOfWeek: number, patch: Partial<BusinessCalendarHoursDto>) => {
    setHoursDraft((prev) => prev.map((row) => (row.dayOfWeek === dayOfWeek ? { ...row, ...patch } : row)));
  };

  const saveHours = async () => {
    if (!managing) return;
    setSavingHours(true);
    try {
      const saved = await businessCalendarsService.replaceHours(
        managing.id,
        hoursDraft.map(({ dayOfWeek, isWorkingDay, startTime, endTime, breakStartTime, breakEndTime }) => ({
          dayOfWeek,
          isWorkingDay,
          startTime,
          endTime,
          breakStartTime: breakStartTime || null,
          breakEndTime: breakEndTime || null,
        })),
      );
      setHoursDraft(saved);
      toast.show("success", "Weekly hours updated");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to save weekly hours"));
    } finally {
      setSavingHours(false);
    }
  };

  const onAddHoliday = async (values: HolidayForm) => {
    if (!managing) return;
    setAddingHoliday(true);
    try {
      const holiday = await businessCalendarsService.addHoliday(managing.id, {
        ...values,
        startTime: values.startTime || null,
        endTime: values.endTime || null,
      });
      setManaging({ ...managing, holidays: [...managing.holidays, holiday].sort((a, b) => a.date.localeCompare(b.date)) });
      resetHoliday({ date: "", name: "", startTime: "", endTime: "" });
      toast.show("success", `${values.name} added`);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to add holiday"));
    } finally {
      setAddingHoliday(false);
    }
  };

  const removeHoliday = async (holidayId: string) => {
    if (!managing) return;
    try {
      await businessCalendarsService.removeHoliday(managing.id, holidayId);
      setManaging({ ...managing, holidays: managing.holidays.filter((h) => h.id !== holidayId) });
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to remove holiday"));
    }
  };

  return (
    <AppLayout
      title="Business Calendars"
      subtitle="Working days, hours, and holidays an SLA policy can calculate against"
      actions={
        canCreate && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="size-4" /> New calendar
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
            placeholder="Search by name"
            className="w-full rounded-md border border-dark-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-lg border border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <table className="w-full text-left text-sm">
          <thead className="bg-dark-50 text-dark-500 dark:bg-dark-800 dark:text-dark-400">
            <tr>
              <th className="px-4 py-3 font-medium">Name</th>
              <th className="px-4 py-3 font-medium">Timezone</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dark-100 dark:divide-dark-800">
            {loading ? (
              <SkeletonTableRows rows={5} columns={4} />
            ) : result && result.items.length > 0 ? (
              result.items.map((cal) => (
                <tr key={cal.id}>
                  <td className="px-4 py-3 text-dark-900 dark:text-dark-50">
                    <div className="flex items-center gap-2">
                      {cal.name}
                      {cal.isDefault && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                          title="Falls back to this calendar when an SLA policy version doesn't pick one explicitly"
                        >
                          <Star className="size-3" /> Default
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-dark-600 dark:text-dark-300">{cal.timezone}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        cal.status === "active"
                          ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                          : "bg-dark-100 text-dark-600 dark:bg-dark-800 dark:text-dark-300"
                      }`}
                    >
                      {cal.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-3">
                      <button
                        onClick={() => openManage(cal)}
                        className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                        title={`${canUpdate ? "Manage" : "View"} ${cal.name}'s hours and holidays`}
                        aria-label={`${canUpdate ? "Manage" : "View"} ${cal.name}'s hours and holidays`}
                      >
                        <CalendarDays className="size-4" />
                      </button>
                      {canUpdate && (
                        <button
                          onClick={() => openEdit(cal)}
                          className="text-dark-400 hover:text-brand-600 dark:hover:text-brand-400"
                          title={`Edit ${cal.name}`}
                          aria-label={`Edit ${cal.name}`}
                        >
                          <Pencil className="size-4" />
                        </button>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => setPendingDelete(cal)}
                          className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                          title={`Delete ${cal.name}`}
                          aria-label={`Delete ${cal.name}`}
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
                  No business calendars found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {result && result.total > 0 && (
          <Pagination
            page={page}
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
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">New business calendar</h2>
            <form onSubmit={handleSubmit(onCreate)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={errors.name?.message} {...register("name")} />
              <FormField label="Description" error={errors.description?.message} {...register("description")} />
              <FormField
                label="Timezone (IANA name)"
                error={errors.timezone?.message}
                placeholder="e.g. America/New_York or UTC"
                {...register("timezone")}
              />
              <label className="flex items-center gap-2 text-sm text-dark-600 dark:text-dark-300">
                <input type="checkbox" className="size-4 rounded border-dark-300" {...register("isDefault")} />
                Make this the default calendar
              </label>
              <p className="text-sm text-dark-500 dark:text-dark-400">
                Starts with a Mon-Fri 09:00-17:00 week — customize it from the calendar icon once it's created.
              </p>
              <div className="mt-2 flex justify-end gap-2">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setShowCreate(false);
                    reset({ timezone: "UTC" });
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" loading={isSubmitting}>
                  Create calendar
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit business calendar</h2>
            <form onSubmit={handleEditSubmit(onEdit)} className="mt-4 flex flex-col gap-4" noValidate>
              <FormField label="Name" error={editErrors.name?.message} {...registerEdit("name")} />
              <FormField label="Description" error={editErrors.description?.message} {...registerEdit("description")} />
              <FormField label="Timezone (IANA name)" error={editErrors.timezone?.message} {...registerEdit("timezone")} />
              <label className="flex items-center gap-2 text-sm text-dark-600 dark:text-dark-300">
                <input
                  type="checkbox"
                  className="size-4 rounded border-dark-300 disabled:opacity-50"
                  disabled={editing.isDefault}
                  {...registerEdit("isDefault")}
                />
                Make this the default calendar
              </label>
              {editing.isDefault && (
                <p className="text-sm text-dark-500 dark:text-dark-400">
                  This is already the default — make another calendar default instead of unsetting this one.
                </p>
              )}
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
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarDays className="size-5 text-brand-600 dark:text-brand-400" aria-hidden />
                <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">
                  {managing ? `${managing.name} — hours & holidays` : "Loading…"}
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
                {Array.from({ length: 7 }).map((_, i) => (
                  <div key={i} className="h-8 w-full animate-pulse rounded bg-dark-100 dark:bg-dark-700" />
                ))}
              </div>
            ) : (
              <div className="mt-4 flex-1 overflow-y-auto pr-1">
                <section>
                  <h3 className="text-sm font-semibold text-dark-700 dark:text-dark-200">Weekly hours ({managing.timezone})</h3>
                  <div className="mt-2 flex flex-col gap-2">
                    {hoursDraft
                      .slice()
                      .sort((a, b) => a.dayOfWeek - b.dayOfWeek)
                      .map((row) => (
                        <div key={row.dayOfWeek} className="flex flex-wrap items-center gap-3 rounded-md border border-dark-100 px-3 py-2 dark:border-dark-700">
                          <label className="flex w-32 items-center gap-2 text-sm text-dark-700 dark:text-dark-200">
                            <input
                              type="checkbox"
                              className="size-4 rounded border-dark-300"
                              checked={row.isWorkingDay}
                              disabled={!canUpdate}
                              onChange={(e) => updateHourRow(row.dayOfWeek, { isWorkingDay: e.target.checked })}
                            />
                            {DAY_NAMES[row.dayOfWeek]}
                          </label>
                          <input
                            type="time"
                            value={row.startTime}
                            disabled={!canUpdate || !row.isWorkingDay}
                            onChange={(e) => updateHourRow(row.dayOfWeek, { startTime: e.target.value })}
                            className="rounded-md border border-dark-300 px-2 py-1 text-sm disabled:opacity-50 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                          />
                          <span className="text-sm text-dark-500 dark:text-dark-400">to</span>
                          <input
                            type="time"
                            value={row.endTime}
                            disabled={!canUpdate || !row.isWorkingDay}
                            onChange={(e) => updateHourRow(row.dayOfWeek, { endTime: e.target.value })}
                            className="rounded-md border border-dark-300 px-2 py-1 text-sm disabled:opacity-50 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                          />
                          <span className="text-sm text-dark-500 dark:text-dark-400">break</span>
                          {(["breakStartTime", "breakEndTime"] as const).map((field) => (
                            <input
                              key={field}
                              type="time"
                              aria-label={`${DAY_NAMES[row.dayOfWeek]} ${field === "breakStartTime" ? "break start" : "break end"}`}
                              value={row[field] ?? ""}
                              disabled={!canUpdate || !row.isWorkingDay}
                              onChange={(e) => updateHourRow(row.dayOfWeek, { [field]: e.target.value || null })}
                              className="rounded-md border border-dark-300 px-2 py-1 text-sm disabled:opacity-50 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                            />
                          ))}
                        </div>
                      ))}
                  </div>
                  {canUpdate && (
                    <div className="mt-3 flex justify-end">
                      <Button onClick={saveHours} loading={savingHours}>
                        Save weekly hours
                      </Button>
                    </div>
                  )}
                </section>

                <section className="mt-6 border-t border-dark-100 pt-4 dark:border-dark-700">
                  <h3 className="text-sm font-semibold text-dark-700 dark:text-dark-200">Holidays</h3>
                  <div className="mt-2 flex flex-col gap-1">
                    {managing.holidays.length === 0 && (
                      <p className="text-sm text-dark-500 dark:text-dark-400">No holidays added yet.</p>
                    )}
                    {managing.holidays.map((h) => (
                      <div key={h.id} className="flex items-center justify-between rounded-md border border-dark-100 px-3 py-2 text-sm dark:border-dark-700">
                        <span className="text-dark-700 dark:text-dark-200">
                          {h.date} — {h.name}
                          {h.startTime && h.endTime ? ` (${h.startTime} to ${h.endTime})` : ""}
                        </span>
                        {canUpdate && (
                          <button
                            onClick={() => removeHoliday(h.id)}
                            className="text-dark-400 hover:text-red-600 dark:hover:text-red-400"
                            title={`Remove ${h.name}`}
                            aria-label={`Remove ${h.name}`}
                          >
                            <Trash2 className="size-4" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                  {canUpdate && (
                    <form onSubmit={handleHolidaySubmit(onAddHoliday)} className="mt-3 flex flex-wrap items-end gap-2" noValidate>
                      <div className="w-40">
                        <FormField label="Date" type="date" error={holidayErrors.date?.message} {...registerHoliday("date")} />
                      </div>
                      <div className="flex-1">
                        <FormField label="Name" error={holidayErrors.name?.message} {...registerHoliday("name")} />
                      </div>
                      <div className="w-28">
                        <FormField label="From (optional)" type="time" {...registerHoliday("startTime")} />
                      </div>
                      <div className="w-28">
                        <FormField label="To (optional)" type="time" {...registerHoliday("endTime")} />
                      </div>
                      <Button type="submit" variant="secondary" loading={addingHoliday}>
                        <Plus className="size-4" /> Add holiday
                      </Button>
                    </form>
                  )}
                </section>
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
        title="Delete business calendar"
        description={
          pendingDelete
            ? `This permanently deletes the "${pendingDelete.name}" calendar. It can't be deleted while it's the default or while an SLA policy version references it.`
            : ""
        }
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppLayout>
  );
}
