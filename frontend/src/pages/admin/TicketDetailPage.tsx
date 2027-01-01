import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, ArrowUpCircle, Check, Download, FileText, Lock, MessageSquare, Paperclip, Pencil, Send, Trash2, Upload, X } from "lucide-react";
import { AppLayout } from "../../layouts/AppLayout";
import { Button } from "../../components/ui/Button";
import { ConfirmDeleteModal } from "../../components/ui/ConfirmDeleteModal";
import { FormField } from "../../components/ui/FormField";
import { RichTextEditor } from "../../components/ui/RichTextEditor";
import type { RichTextEditorHandle } from "../../components/ui/RichTextEditor";
import { SlaPanel } from "../../components/sla/SlaPanel";
import { useToast } from "../../components/ui/Toast";
import { supportTicketsService } from "../../services/supportTickets.service";
import { applicationModulesService } from "../../services/applicationModules.service";
import { customersService } from "../../services/customers.service";
import { getApiErrorMessage } from "../../services/api";
import { usePermission, useAuthStore } from "../../store/auth.store";
import { TicketPhase3Panels } from "../../components/phase3/TicketPanels";
import type { EscalationTriggerType, TicketDto } from "../../types/ticket";
import type { ApplicationModuleDto } from "../../types/applicationModule";
import type { StatusOptionDto, SupportTicketFormOptionsDto } from "../../types/supportTicket";
import type { StatusChangeDetails } from "../../types/ticket";
import { availableStatuses, transitionKind } from "../../components/tickets/lifecycle";
import { StatusChangeDialog } from "../../components/tickets/StatusChangeDialog";
import { CONTEXT_FIELDS, contextFieldsShape } from "../../components/tickets/contextFields";
import { ContextFieldInputs, ContextSection, ResolutionSection } from "../../components/tickets/TicketExtras";

/** Sprint 25 (Automatic Escalation) — the Escalation History list's human-readable reason, keyed the same way backend tickets.service.ts's `ESCALATION_TRIGGER_LABELS` is (`MANUAL` is handled separately at the call site, since it renders as "Manually escalated" rather than "Auto-escalated (...)"). */
const ESCALATION_TRIGGER_LABELS: Record<Exclude<EscalationTriggerType, "MANUAL">, string> = {
  SLA_WARNING: "SLA warning",
  SLA_BREACH: "SLA breach",
  BREACH_DURATION: "prolonged SLA breach",
};

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function Field({ label, value }: { label: string; value: string | number | null | undefined }) {
  if (value === null || value === undefined || value === "") return null;
  return (
    <div>
      <dt className="text-xs font-medium uppercase tracking-wide text-dark-400 dark:text-dark-500">{label}</dt>
      <dd className="mt-0.5 text-sm text-dark-900 dark:text-dark-50">{value}</dd>
    </div>
  );
}

const editSchema = z.object({
  ticketTypeId: z.string().min(1, "Required"),
  categoryId: z.string().optional(),
  moduleId: z.string().optional(),
  summary: z.string().min(1, "Required").max(255),
  description: z.string().min(1, "Required"),
  expectedResult: z.string().optional(),
  actualResult: z.string().optional(),
  stepsToReproduce: z.string().optional(),
  applicationVersion: z.string().optional(),
  environment: z.string().optional(),
  browser: z.string().optional(),
  operatingSystem: z.string().optional(),
  device: z.string().optional(),
  businessImpact: z.string().optional(),
  usersAffected: z
    .string()
    .optional()
    .refine((v) => !v || /^\d+$/.test(v), "Must be a whole number"),
  customerReference: z.string().optional(),
  tags: z.string().optional(),
  ...contextFieldsShape,
});
type EditForm = z.infer<typeof editSchema>;

const selectClass =
  "rounded-md border border-dark-300 bg-white px-3 py-2 text-sm dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50";

/** PRD §25.3 Support Ticket Details — every processing action from Sprint 6 (backend modules/tickets/tickets.service.ts), nested under the ticket's own customer (see support-tickets.routes.ts). */
export function TicketDetailPage() {
  const { customerId, ticketId } = useParams<{ customerId: string; ticketId: string }>();
  const navigate = useNavigate();
  const toast = useToast();

  const canUpdate = usePermission("TICKET_UPDATE");
  const canAssign = usePermission("TICKET_ASSIGN");
  const canReassign = usePermission("TICKET_REASSIGN");
  const canResolve = usePermission("TICKET_RESOLVE");
  const canClose = usePermission("TICKET_CLOSE");
  const canReopen = usePermission("TICKET_REOPEN");
  const canComment = usePermission("COMMENT_CREATE");
  const canInternalNote = usePermission("INTERNAL_NOTE_CREATE");
  const canDeleteAttachment = usePermission("ATTACHMENT_DELETE");
  const canUploadAttachment = usePermission("ATTACHMENT_UPLOAD");
  // Round-2 gap-fix (Tier 1 #2) — these gate whether the *route* is
  // reachable at all for this role; the backend separately restricts each
  // one to a comment the caller themselves authored (see
  // support-tickets.controller.ts's `updateComment`/`deleteComment`), which
  // `isOwnComment` below re-checks client-side purely for showing the
  // right controls.
  const canUpdateComment = usePermission("COMMENT_UPDATE");
  const canDeleteComment = usePermission("COMMENT_DELETE");
  /** Sprint 24 (L1/L2/L3) — reused from `ESCALATION_EXECUTE`'s seed grant (Support Manager/Support Engineer); no separate "trigger" permission exists (see backend support-tickets.routes.ts's doc comment). */
  const canEscalate = usePermission("ESCALATION_EXECUTE");
  const currentUserId = useAuthStore((s) => s.user?.id);
  const canAssignAny = canAssign || canReassign;
  const canChangeStatus = canUpdate || canResolve || canClose || canReopen;

  const [ticket, setTicket] = useState<TicketDto | null>(null);
  const [customerName, setCustomerName] = useState<string>("");
  const [options, setOptions] = useState<SupportTicketFormOptionsDto | null>(null);
  const [modules, setModules] = useState<ApplicationModuleDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [assigneeSelect, setAssigneeSelect] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [statusSelect, setStatusSelect] = useState("");
  const [changingStatus, setChangingStatus] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<StatusOptionDto | null>(null);
  const [prioritySelect, setPrioritySelect] = useState("");
  const [changingPriority, setChangingPriority] = useState(false);
  const [severitySelect, setSeveritySelect] = useState("");
  const [changingSeverity, setChangingSeverity] = useState(false);
  const [postingComment, setPostingComment] = useState(false);
  const [postingNote, setPostingNote] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; fileName: string } | null>(null);
  const [deletingAttachment, setDeletingAttachment] = useState(false);

  // Round-2 gap-fix (Tier 4 #9 "Rich text") — the comment/note composers are
  // uncontrolled `RichTextEditor`s (see that component's doc comment for
  // why), so `commentEditorRef.current?.getHtml()` is read only when the
  // user clicks Post, not on every keystroke.
  const commentEditorRef = useRef<RichTextEditorHandle>(null);
  const noteEditorRef = useRef<RichTextEditorHandle>(null);
  const [commentEmpty, setCommentEmpty] = useState(true);
  const [noteEmpty, setNoteEmpty] = useState(true);
  const [pendingCommentFiles, setPendingCommentFiles] = useState<File[]>([]);
  const [pendingNoteFiles, setPendingNoteFiles] = useState<File[]>([]);
  const commentFileInputRef = useRef<HTMLInputElement>(null);
  const noteFileInputRef = useRef<HTMLInputElement>(null);

  // Round-2 gap-fix (Tier 1 #2 "Comment edit/delete") — only one comment can
  // be in edit mode at a time, so a single ref suffices; remounting the
  // editor with `key={editingCommentId}` (below) reseeds its content
  // whenever the target changes.
  const editEditorRef = useRef<RichTextEditorHandle>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editEmpty, setEditEmpty] = useState(false);
  const [savingCommentEdit, setSavingCommentEdit] = useState(false);
  const [deleteCommentTarget, setDeleteCommentTarget] = useState<string | null>(null);
  const [deletingComment, setDeletingComment] = useState(false);

  // New Gap 13 (Round-2 cross-check finding) — a ticket-level upload
  // control for the Attachments section (the vendor side previously had no
  // way to add a file to a ticket at all).
  const [uploadingAttachment, setUploadingAttachment] = useState(false);
  const attachmentFileInputRef = useRef<HTMLInputElement>(null);

  // Sprint 24 (L1/L2/L3) — the manual-escalation dialog's own local state.
  const [showEscalate, setShowEscalate] = useState(false);
  const [escalateTargetGroupId, setEscalateTargetGroupId] = useState("");
  const [escalateNotes, setEscalateNotes] = useState("");
  const [escalating, setEscalating] = useState(false);

  // Sprint 25 (Automatic Escalation) — which escalation-history row (if any) is mid-acknowledge, for a per-row loading state rather than one shared spinner.
  const [acknowledgingId, setAcknowledgingId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<EditForm>({ resolver: zodResolver(editSchema) });

  const load = async () => {
    if (!customerId || !ticketId) return;
    setLoading(true);
    try {
      const [t, opts] = await Promise.all([supportTicketsService.getById(customerId, ticketId), supportTicketsService.getFormOptions()]);
      setTicket(t);
      setOptions(opts);
      setAssigneeSelect(t.assignedTo ?? "");
      setPrioritySelect(t.priorityId);
      setSeveritySelect(t.severityId);
      setStatusSelect("");
      customersService
        .getById(customerId)
        .then((c) => setCustomerName(c.name))
        .catch(() => setCustomerName(""));
      applicationModulesService
        .list(t.applicationId, { page: 1, pageSize: 100, sortBy: "name", sortDir: "ASC" })
        .then((res) => setModules(res.items))
        .catch(() => setModules([]));
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to load this ticket"));
    } finally {
      setLoading(false);
    }
  };

  /** Re-reads the ticket after a panel changed it, without blanking the page. */
  const refreshTicket = async () => {
    if (!customerId || !ticketId) return;
    try {
      const t = await supportTicketsService.getById(customerId, ticketId);
      setTicket(t);
      setAssigneeSelect(t.assignedTo ?? "");
      setPrioritySelect(t.priorityId);
      setSeveritySelect(t.severityId);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to refresh this ticket"));
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId, ticketId]);

  const openEdit = () => {
    if (!ticket) return;
    reset({
      ticketTypeId: ticket.ticketTypeId,
      categoryId: ticket.categoryId ?? "",
      moduleId: ticket.moduleId ?? "",
      summary: ticket.summary,
      description: ticket.description,
      expectedResult: ticket.expectedResult ?? "",
      actualResult: ticket.actualResult ?? "",
      stepsToReproduce: ticket.stepsToReproduce ?? "",
      applicationVersion: ticket.applicationVersion ?? "",
      environment: ticket.environment ?? "",
      browser: ticket.browser ?? "",
      operatingSystem: ticket.operatingSystem ?? "",
      device: ticket.device ?? "",
      businessImpact: ticket.businessImpact ?? "",
      usersAffected: ticket.usersAffected != null ? String(ticket.usersAffected) : "",
      customerReference: ticket.customerReference ?? "",
      tags: ticket.tags ?? "",
      ...Object.fromEntries(CONTEXT_FIELDS.map((f) => [f.key, ticket[f.key] ?? ""])),
    });
    setShowEdit(true);
  };

  const onEdit = async (values: EditForm) => {
    if (!customerId || !ticketId) return;
    try {
      const updated = await supportTicketsService.update(customerId, ticketId, {
        ...values,
        categoryId: values.categoryId || null,
        moduleId: values.moduleId || null,
        desiredResolutionDate: values.desiredResolutionDate || null,
        usersAffected: values.usersAffected ? Number(values.usersAffected) : null,
      });
      setTicket(updated);
      setShowEdit(false);
      toast.show("success", "Ticket updated");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update the ticket"));
    }
  };

  const saveAssignee = async () => {
    if (!customerId || !ticketId) return;
    setAssigning(true);
    try {
      const updated = await supportTicketsService.assign(customerId, ticketId, assigneeSelect || null);
      setTicket(updated);
      toast.show("success", assigneeSelect ? "Ticket assigned" : "Ticket unassigned");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to update the assignee"));
    } finally {
      setAssigning(false);
    }
  };

  /** Opens the details dialog first when the transition has something to record (PRD §67/§68). */
  const requestStatus = (targetStatusId: string) => {
    const current = options?.statuses.find((s) => s.id === ticket?.statusId);
    const target = options?.statuses.find((s) => s.id === targetStatusId);
    if (!current || !target) return;
    if (transitionKind(current, target) === "move") void applyStatus(target.id);
    else setPendingStatus(target);
  };

  const applyStatus = async (targetStatusId: string, details?: StatusChangeDetails) => {
    if (!customerId || !ticketId || !targetStatusId) return;
    setChangingStatus(true);
    try {
      const updated = await supportTicketsService.changeStatus(customerId, ticketId, targetStatusId, details);
      setTicket(updated);
      setStatusSelect("");
      setAssigneeSelect(updated.assignedTo ?? "");
      setPendingStatus(null);
      toast.show("success", "Status updated");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to change status"));
    } finally {
      setChangingStatus(false);
    }
  };

  const savePriority = async () => {
    if (!customerId || !ticketId || !prioritySelect) return;
    setChangingPriority(true);
    try {
      let updated: TicketDto;
      try {
        updated = await supportTicketsService.changePriority(customerId, ticketId, prioritySelect);
      } catch (err) {
        if (!/reason/i.test(getApiErrorMessage(err, ""))) throw err;
        const reason = window.prompt(`${getApiErrorMessage(err, "")}\nReason:`);
        if (!reason) return;
        updated = await supportTicketsService.changePriority(customerId, ticketId, prioritySelect, reason);
      }
      setTicket(updated);
      toast.show("success", "Priority updated");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to change priority"));
    } finally {
      setChangingPriority(false);
    }
  };

  const saveSeverity = async () => {
    if (!customerId || !ticketId || !severitySelect) return;
    setChangingSeverity(true);
    try {
      const updated = await supportTicketsService.changeSeverity(customerId, ticketId, severitySelect);
      setTicket(updated);
      toast.show("success", "Severity updated");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to change severity"));
    } finally {
      setChangingSeverity(false);
    }
  };

  /** Sprint 24 (L1/L2/L3) — the manual-escalation dialog's submit action. Server rejects re-escalating to the ticket's current group (`SUPPORT_GROUP_UNCHANGED`) — the dropdown already excludes it below, but the error still surfaces normally if it somehow gets through. */
  const submitEscalate = async () => {
    if (!customerId || !ticketId || !escalateTargetGroupId) return;
    setEscalating(true);
    try {
      const updated = await supportTicketsService.escalate(customerId, ticketId, escalateTargetGroupId, escalateNotes.trim());
      setTicket(updated);
      toast.show("success", `Ticket escalated to ${updated.supportGroupName}`);
      setShowEscalate(false);
      setEscalateTargetGroupId("");
      setEscalateNotes("");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to escalate this ticket"));
    } finally {
      setEscalating(false);
    }
  };

  /** Sprint 25 (Automatic Escalation) — "acknowledging an escalation landing on their own ticket" (`ESCALATION_EXECUTE`'s second intended use, alongside triggering one manually above). Idempotent server-side (`400` on an already-acknowledged row), so no client-side guard beyond disabling the button once a request for this row is in flight. */
  const acknowledgeEscalation = async (escalationId: string) => {
    if (!customerId || !ticketId) return;
    setAcknowledgingId(escalationId);
    try {
      const updated = await supportTicketsService.acknowledgeEscalation(customerId, ticketId, escalationId);
      setTicket(updated);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to acknowledge this escalation"));
    } finally {
      setAcknowledgingId(null);
    }
  };

  const downloadAttachment = async (attachmentId: string, fileName: string) => {
    if (!customerId || !ticketId) return;
    setDownloadingId(attachmentId);
    try {
      await supportTicketsService.downloadAttachment(customerId, ticketId, attachmentId, fileName);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to download this attachment"));
    } finally {
      setDownloadingId(null);
    }
  };

  const confirmDeleteAttachment = async () => {
    if (!customerId || !ticketId || !deleteTarget) return;
    setDeletingAttachment(true);
    try {
      await supportTicketsService.deleteAttachment(customerId, ticketId, deleteTarget.id);
      setTicket((prev) => (prev ? { ...prev, attachments: prev.attachments.filter((a) => a.id !== deleteTarget.id) } : prev));
      toast.show("success", "Attachment deleted");
      setDeleteTarget(null);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete this attachment"));
    } finally {
      setDeletingAttachment(false);
    }
  };

  const postComment = async () => {
    if (!customerId || !ticketId || !commentEditorRef.current || commentEditorRef.current.isEmpty()) return;
    setPostingComment(true);
    try {
      const html = commentEditorRef.current.getHtml();
      const comment = await supportTicketsService.addComment(customerId, ticketId, html);
      // Round-2 gap-fix (Tier 4 #8) — any files picked alongside this
      // comment are uploaded as a second call, scoped to the comment's own
      // id; that call returns the whole ticket (already including the new
      // comment), so it replaces state wholesale instead of appending.
      if (pendingCommentFiles.length > 0) {
        const updated = await supportTicketsService.uploadAttachments(customerId, ticketId, pendingCommentFiles, comment.id);
        setTicket(updated);
        setPendingCommentFiles([]);
      } else {
        setTicket((prev) => (prev ? { ...prev, comments: [...prev.comments, comment] } : prev));
      }
      commentEditorRef.current.clear();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to post the comment"));
    } finally {
      setPostingComment(false);
    }
  };

  const postNote = async () => {
    if (!customerId || !ticketId || !noteEditorRef.current || noteEditorRef.current.isEmpty()) return;
    setPostingNote(true);
    try {
      const html = noteEditorRef.current.getHtml();
      const note = await supportTicketsService.addInternalNote(customerId, ticketId, html);
      if (pendingNoteFiles.length > 0) {
        const updated = await supportTicketsService.uploadAttachments(customerId, ticketId, pendingNoteFiles, note.id);
        setTicket(updated);
        setPendingNoteFiles([]);
      } else {
        setTicket((prev) => (prev ? { ...prev, comments: [...prev.comments, note] } : prev));
      }
      noteEditorRef.current.clear();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to post the internal note"));
    } finally {
      setPostingNote(false);
    }
  };

  /** Round-2 gap-fix (Tier 1 #2 "Comment edit") — see tickets.service.ts's `updateComment` for the author-restriction the backend re-enforces regardless of what the UI shows. */
  const startEditComment = (commentId: string) => {
    setEditEmpty(false);
    setEditingCommentId(commentId);
  };
  const cancelEditComment = () => setEditingCommentId(null);

  const saveEditComment = async (commentId: string) => {
    if (!customerId || !ticketId || !editEditorRef.current || editEditorRef.current.isEmpty()) return;
    setSavingCommentEdit(true);
    try {
      const updated = await supportTicketsService.updateComment(customerId, ticketId, commentId, editEditorRef.current.getHtml());
      setTicket((prev) => (prev ? { ...prev, comments: prev.comments.map((c) => (c.id === commentId ? updated : c)) } : prev));
      setEditingCommentId(null);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to save this comment"));
    } finally {
      setSavingCommentEdit(false);
    }
  };

  /** Round-2 gap-fix (Tier 1 #2 "Comment delete") — the FK behind a comment's attachments is `ON DELETE SET NULL` (backend migration AddCommentAttachmentLink), so any file attached to this comment reverts to a plain ticket-level attachment rather than being deleted — reflected here the same way. */
  const confirmDeleteComment = async () => {
    if (!customerId || !ticketId || !deleteCommentTarget) return;
    setDeletingComment(true);
    try {
      await supportTicketsService.deleteComment(customerId, ticketId, deleteCommentTarget);
      setTicket((prev) =>
        prev
          ? {
              ...prev,
              comments: prev.comments.filter((c) => c.id !== deleteCommentTarget),
              attachments: prev.attachments.map((a) => (a.commentId === deleteCommentTarget ? { ...a, commentId: null } : a)),
            }
          : prev,
      );
      toast.show("success", "Comment deleted");
      setDeleteCommentTarget(null);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to delete this comment"));
    } finally {
      setDeletingComment(false);
    }
  };

  /** New Gap 13 (Round-2 cross-check finding) — a ticket-level upload; not scoped to any comment. */
  const uploadTicketAttachments = async (files: FileList | null) => {
    if (!customerId || !ticketId || !files || files.length === 0) return;
    setUploadingAttachment(true);
    try {
      const updated = await supportTicketsService.uploadAttachments(customerId, ticketId, Array.from(files));
      setTicket(updated);
      toast.show("success", files.length > 1 ? "Files uploaded" : "File uploaded");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to upload the file"));
    } finally {
      setUploadingAttachment(false);
      if (attachmentFileInputRef.current) attachmentFileInputRef.current.value = "";
    }
  };

  if (loading) {
    return (
      <AppLayout title="Ticket">
        <p className="text-sm text-dark-500 dark:text-dark-400">Loading…</p>
      </AppLayout>
    );
  }

  if (!ticket) {
    return (
      <AppLayout title="Ticket">
        <p className="text-sm text-dark-500 dark:text-dark-400">Ticket not found.</p>
      </AppLayout>
    );
  }

  const currentStatus = options?.statuses.find((s) => s.id === ticket.statusId);
  // Only the moves the server allows from here and this user may make (PRD §66).
  const nextStatuses = availableStatuses(options?.statuses ?? [], ticket.statusId, ticket.allowedStatusIds, { canUpdate, canResolve, canClose, canReopen });
  const resolvedStatus = nextStatuses.find((s) => s.isResolved && !s.isClosed);
  const closedStatus = nextStatuses.find((s) => s.isResolved && s.isClosed);
  const reopenStatus = currentStatus && (currentStatus.isResolved || currentStatus.isClosed) ? nextStatuses.find((s) => s.code === "REOPENED") : undefined;
  /** PRD §67 — read-only until reopened; internal notes stay available. */
  const isClosed = Boolean(currentStatus?.isClosed);

  return (
    <AppLayout
      title={ticket.ticketNumber}
      subtitle={customerName ? `${customerName} — ${ticket.summary}` : ticket.summary}
      actions={
        <div className="flex items-center gap-2">
          {canUpdate && !isClosed && (
            <Button variant="secondary" onClick={openEdit}>
              Edit
            </Button>
          )}
          <Button variant="secondary" onClick={() => navigate("/admin/tickets")}>
            <ArrowLeft className="size-4" /> Back to queue
          </Button>
        </div>
      }
    >
      <div className="mx-auto flex max-w-4xl flex-col gap-6">
        <section className="flex flex-wrap items-center gap-2 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <span className="rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700 dark:bg-brand-950 dark:text-brand-300">
            {ticket.statusName}
          </span>
          <span className="rounded-full bg-dark-100 px-3 py-1 text-sm font-medium text-dark-700 dark:bg-dark-800 dark:text-dark-200">
            {ticket.priorityName} priority
          </span>
          <span className="rounded-full bg-dark-100 px-3 py-1 text-sm font-medium text-dark-700 dark:bg-dark-800 dark:text-dark-200">
            {ticket.severityName} severity
          </span>
          <span className="rounded-full bg-dark-100 px-3 py-1 text-sm font-medium text-dark-700 dark:bg-dark-800 dark:text-dark-200">
            {ticket.assignedToName ? `Assigned to ${ticket.assignedToName}` : "Unassigned"}
          </span>
          {/* Sprint 24 (L1/L2/L3) — no automatic initial routing, so this stays absent until the ticket is escalated at least once. */}
          {ticket.supportGroupName && (
            <span className="rounded-full bg-amber-50 px-3 py-1 text-sm font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              {ticket.supportLevelName} — {ticket.supportGroupName}
              {ticket.escalationLevel > 0 && ` (escalated ${ticket.escalationLevel}x)`}
            </span>
          )}
          <span className="ml-auto text-xs text-dark-400">Created {new Date(ticket.createdAt).toLocaleString()}</span>
        </section>

        {isClosed && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-300">
            This ticket is closed and read-only. Reopen it to make changes; internal notes can still be added.
          </p>
        )}

        {canChangeStatus && (
          <section className="flex flex-wrap items-center gap-3 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
            <h2 className="w-full text-sm font-semibold text-dark-900 dark:text-dark-50">Status</h2>
            {resolvedStatus && (
              <Button size="sm" loading={changingStatus} onClick={() => requestStatus(resolvedStatus.id)}>
                Resolve
              </Button>
            )}
            {closedStatus && (
              <Button size="sm" variant="secondary" loading={changingStatus} onClick={() => requestStatus(closedStatus.id)}>
                Close
              </Button>
            )}
            {reopenStatus && (
              <Button size="sm" variant="secondary" loading={changingStatus} onClick={() => requestStatus(reopenStatus.id)}>
                Reopen
              </Button>
            )}
            {canChangeStatus && (
              <div className="ml-auto flex items-center gap-2">
                <select value={statusSelect} onChange={(e) => setStatusSelect(e.target.value)} className={selectClass}>
                  <option value="">Change status to…</option>
                  {nextStatuses.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={changingStatus}
                  disabledReason={!statusSelect ? "Select a status" : undefined}
                  onClick={() => requestStatus(statusSelect)}
                >
                  Apply
                </Button>
              </div>
            )}
          </section>
        )}

        {!isClosed && (canAssignAny || canUpdate) && (
          <section className="flex flex-wrap items-center gap-4 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
            {canAssignAny && (
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Assignee</label>
                <select value={assigneeSelect} onChange={(e) => setAssigneeSelect(e.target.value)} className={selectClass}>
                  <option value="">Unassigned</option>
                  {options?.assignableUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.roleName})
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={assigning}
                  disabledReason={assigneeSelect === (ticket.assignedTo ?? "") ? "No change" : undefined}
                  onClick={saveAssignee}
                >
                  Save
                </Button>
              </div>
            )}
            {canUpdate && (
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Priority</label>
                <select value={prioritySelect} onChange={(e) => setPrioritySelect(e.target.value)} className={selectClass}>
                  {options?.priorities.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={changingPriority}
                  disabledReason={prioritySelect === ticket.priorityId ? "No change" : undefined}
                  onClick={savePriority}
                >
                  Save
                </Button>
              </div>
            )}
            {canUpdate && (
              <div className="flex items-center gap-2">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Severity</label>
                <select value={severitySelect} onChange={(e) => setSeveritySelect(e.target.value)} className={selectClass}>
                  {options?.severities.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="secondary"
                  loading={changingSeverity}
                  disabledReason={severitySelect === ticket.severityId ? "No change" : undefined}
                  onClick={saveSeverity}
                >
                  Save
                </Button>
              </div>
            )}
          </section>
        )}

        {/* Sprint 24 (L1/L2/L3) — current support tier/team plus the manual-escalation trigger. Shown whenever the caller can either see routing state or escalate, mirroring the Status/Assignee sections' own "hide entirely if nothing to show or do" pattern. */}
        {(ticket.supportGroupName || canEscalate) && (
          <section className="flex flex-wrap items-center gap-4 rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
            <div>
              <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Support Routing</h2>
              <p className="mt-0.5 text-sm text-dark-600 dark:text-dark-300">
                {ticket.supportGroupName
                  ? `${ticket.supportLevelName} — ${ticket.supportGroupName} (escalated ${ticket.escalationLevel}x)`
                  : "Not yet escalated"}
              </p>
            </div>
            {canEscalate && !isClosed && (
              <Button
                size="sm"
                variant="secondary"
                className="ml-auto"
                onClick={() => {
                  setEscalateTargetGroupId("");
                  setEscalateNotes("");
                  setShowEscalate(true);
                }}
              >
                <ArrowUpCircle className="size-4" /> Escalate
              </Button>
            )}
          </section>
        )}

        {/* Sprint 25 (Automatic Escalation) — the escalation-history/notifications viewer's list: every escalation this ticket has ever had, manual (Sprint 24) or automatic, newest first. Hidden entirely until the ticket has been escalated at least once, same "nothing to show" pattern as Support Routing above. */}
        {ticket.escalations.length > 0 && (
          <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
            <h2 className="mb-3 text-sm font-semibold text-dark-900 dark:text-dark-50">Escalation History</h2>
            <ol className="flex flex-col gap-3">
              {ticket.escalations.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-dark-100 px-3 py-2 dark:border-dark-700">
                  <div>
                    <p className="text-sm text-dark-900 dark:text-dark-50">
                      {e.triggerType === "MANUAL" ? "Manually escalated" : `Auto-escalated (${ESCALATION_TRIGGER_LABELS[e.triggerType]})`}
                      {e.fromSupportLevelName ? ` from ${e.fromSupportLevelName}` : ""} to {e.toSupportGroupName}
                    </p>
                    <p className="text-xs text-dark-400">
                      {new Date(e.triggeredAt).toLocaleString()}
                      {e.escalatedByName ? ` by ${e.escalatedByName}` : ""}
                      {e.notes ? ` — ${e.notes}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                        e.status === "PENDING"
                          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                          : "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                      }`}
                    >
                      {e.status === "PENDING" ? "Pending" : "Acknowledged"}
                    </span>
                    {e.status === "PENDING" && canEscalate && (
                      <Button size="sm" variant="secondary" loading={acknowledgingId === e.id} onClick={() => acknowledgeEscalation(e.id)}>
                        <Check className="size-4" /> Acknowledge
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        )}

        <SlaPanel sla={ticket.sla} warnWhenMissing />

        <ResolutionSection ticket={ticket} />

        <TicketPhase3Panels customerId={customerId!} ticket={ticket} onChanged={() => void refreshTicket()} />

        <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="mb-3 text-sm font-semibold text-dark-900 dark:text-dark-50">Details</h2>
          <dl className="grid grid-cols-2 gap-4">
            <Field label="Application" value={ticket.applicationName} />
            <Field label="Module" value={ticket.moduleName} />
            <Field label="Ticket type" value={ticket.ticketTypeName} />
            <Field label="Category" value={ticket.categoryName} />
          </dl>
          <div className="mt-4">
            <dt className="text-xs font-medium uppercase tracking-wide text-dark-400 dark:text-dark-500">Description</dt>
            <dd className="mt-0.5 whitespace-pre-wrap text-sm text-dark-900 dark:text-dark-50">{ticket.description}</dd>
          </div>
        </section>

        {(ticket.expectedResult || ticket.actualResult || ticket.stepsToReproduce) && (
          <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
            <h2 className="mb-3 text-sm font-semibold text-dark-900 dark:text-dark-50">Defect Info</h2>
            <div className="flex flex-col gap-4">
              <Field label="Expected result" value={ticket.expectedResult} />
              <Field label="Actual result" value={ticket.actualResult} />
              <Field label="Steps to reproduce" value={ticket.stepsToReproduce} />
            </div>
          </section>
        )}

        {(ticket.applicationVersion || ticket.environment || ticket.browser || ticket.operatingSystem || ticket.device) && (
          <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
            <h2 className="mb-3 text-sm font-semibold text-dark-900 dark:text-dark-50">Environment</h2>
            <dl className="grid grid-cols-2 gap-4">
              <Field label="Application version" value={ticket.applicationVersion} />
              <Field label="Environment" value={ticket.environment} />
              <Field label="Browser" value={ticket.browser} />
              <Field label="Operating system" value={ticket.operatingSystem} />
              <Field label="Device" value={ticket.device} />
            </dl>
          </section>
        )}

        {(ticket.businessImpact || ticket.usersAffected || ticket.customerReference || ticket.tags) && (
          <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
            <h2 className="mb-3 text-sm font-semibold text-dark-900 dark:text-dark-50">Business Impact</h2>
            <dl className="grid grid-cols-2 gap-4">
              <Field label="Business impact" value={ticket.businessImpact} />
              <Field label="Users affected" value={ticket.usersAffected} />
              <Field label="Customer reference" value={ticket.customerReference} />
              <Field label="Tags" value={ticket.tags} />
            </dl>
          </section>
        )}

        <ContextSection ticket={ticket} />

        <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-dark-900 dark:text-dark-50">Attachments</h2>
            {/* New Gap 13 (Round-2 cross-check finding) — before this, only the customer portal could ever add a file to a ticket. */}
            {canUploadAttachment && !isClosed && (
              <>
                <input
                  ref={attachmentFileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => void uploadTicketAttachments(e.target.files)}
                />
                <Button variant="secondary" size="sm" loading={uploadingAttachment} onClick={() => attachmentFileInputRef.current?.click()}>
                  <Upload className="size-4" /> Upload
                </Button>
              </>
            )}
          </div>
          {/* Comment-scoped attachments (Tier 4 #8) render nested under their own comment below; this list is ticket-level only. */}
          {ticket.attachments.filter((a) => !a.commentId).length === 0 ? (
            <p className="text-sm text-dark-500 dark:text-dark-400">No attachments.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {ticket.attachments
                .filter((a) => !a.commentId)
                .map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 rounded-md border border-dark-200 px-3 py-2 text-sm dark:border-dark-700">
                    <span className="flex min-w-0 items-center gap-2 text-dark-700 dark:text-dark-200">
                      <Paperclip className="size-4 shrink-0" aria-hidden />
                      <span className="truncate">{a.fileName}</span>
                      <span className="shrink-0 text-xs text-dark-400">{formatSize(a.sizeBytes)}</span>
                    </span>
                    <span className="flex shrink-0 items-center gap-1">
                      <Button variant="ghost" size="sm" loading={downloadingId === a.id} onClick={() => downloadAttachment(a.id, a.fileName)}>
                        <Download className="size-4" /> Download
                      </Button>
                      {canDeleteAttachment && (
                        <Button variant="ghost" size="sm" onClick={() => setDeleteTarget({ id: a.id, fileName: a.fileName })}>
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </span>
                  </li>
                ))}
            </ul>
          )}
        </section>

        <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="mb-3 text-sm font-semibold text-dark-900 dark:text-dark-50">Comments &amp; Internal Notes</h2>
          {ticket.comments.length === 0 ? (
            <p className="text-sm text-dark-500 dark:text-dark-400">No comments yet.</p>
          ) : (
            <ul className="mb-4 flex flex-col gap-3">
              {ticket.comments.map((c) => {
                const isOwnComment = c.authorId === currentUserId;
                const commentAttachments = ticket.attachments.filter((a) => a.commentId === c.id);
                const isEditing = editingCommentId === c.id;
                return (
                  <li key={c.id} className="flex gap-3">
                    <div
                      className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full ${
                        c.isInternal
                          ? "bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300"
                          : "bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300"
                      }`}
                    >
                      {c.isInternal ? <Lock className="size-3.5" aria-hidden /> : <MessageSquare className="size-3.5" aria-hidden />}
                    </div>
                    <div
                      className={`min-w-0 flex-1 rounded-md px-3 py-2 ${
                        c.isInternal ? "bg-amber-50 dark:bg-amber-950/40" : "bg-dark-50 dark:bg-dark-800"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-dark-900 dark:text-dark-50">
                          {c.authorName}
                          {c.isInternal && <span className="ml-2 text-xs font-normal uppercase text-amber-700 dark:text-amber-400">Internal</span>}
                          {c.updatedAt !== c.createdAt && <span className="ml-2 text-xs font-normal text-dark-400">(edited)</span>}
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          <span className="text-xs text-dark-400">{new Date(c.createdAt).toLocaleString()}</span>
                          {/* Round-2 gap-fix (Tier 1 #2) — author-restricted on the backend regardless of what the UI shows; `isOwnComment` just decides whether to show the controls at all. */}
                          {!isEditing && isOwnComment && canUpdateComment && (c.isInternal || !isClosed) && (
                            <Button variant="ghost" size="sm" onClick={() => startEditComment(c.id)} title="Edit">
                              <Pencil className="size-3.5" />
                            </Button>
                          )}
                          {!isEditing && isOwnComment && canDeleteComment && (c.isInternal || !isClosed) && (
                            <Button variant="ghost" size="sm" onClick={() => setDeleteCommentTarget(c.id)} title="Delete">
                              <Trash2 className="size-3.5" />
                            </Button>
                          )}
                        </span>
                      </div>
                      {isEditing ? (
                        <div className="mt-2 flex flex-col gap-2">
                          <RichTextEditor key={c.id} ref={editEditorRef} defaultValue={c.comment} ariaLabel="Edit comment" onEmptyChange={setEditEmpty} />
                          <div className="flex justify-end gap-2">
                            <Button variant="secondary" size="sm" onClick={cancelEditComment}>
                              <X className="size-3.5" /> Cancel
                            </Button>
                            <Button
                              size="sm"
                              loading={savingCommentEdit}
                              disabledReason={editEmpty ? "Enter a comment" : undefined}
                              onClick={() => saveEditComment(c.id)}
                            >
                              <Check className="size-3.5" /> Save
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="rich-text-content mt-1 text-sm text-dark-700 dark:text-dark-200" dangerouslySetInnerHTML={{ __html: c.comment }} />
                      )}
                      {commentAttachments.length > 0 && (
                        <ul className="mt-2 flex flex-col gap-1 border-t border-dark-200 pt-2 dark:border-dark-700">
                          {commentAttachments.map((a) => (
                            <li key={a.id} className="flex items-center justify-between gap-2 text-xs">
                              <span className="flex min-w-0 items-center gap-1.5 text-dark-600 dark:text-dark-300">
                                <Paperclip className="size-3.5 shrink-0" aria-hidden />
                                <span className="truncate">{a.fileName}</span>
                                <span className="shrink-0 text-dark-400">{formatSize(a.sizeBytes)}</span>
                              </span>
                              <Button variant="ghost" size="sm" loading={downloadingId === a.id} onClick={() => downloadAttachment(a.id, a.fileName)}>
                                <Download className="size-3.5" />
                              </Button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {canComment && !isClosed && (
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Public comment</label>
                <RichTextEditor ref={commentEditorRef} placeholder="Visible to the customer…" ariaLabel="Public comment" onEmptyChange={setCommentEmpty} />
                {pendingCommentFiles.length > 0 && (
                  <ul className="flex flex-col gap-1">
                    {pendingCommentFiles.map((f, i) => (
                      <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 text-xs text-dark-500 dark:text-dark-400">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Paperclip className="size-3.5 shrink-0" aria-hidden />
                          <span className="truncate">{f.name}</span>
                        </span>
                        <button
                          type="button"
                          className="text-dark-400 hover:text-dark-700 dark:hover:text-dark-200"
                          onClick={() => setPendingCommentFiles((prev) => prev.filter((_, idx) => idx !== i))}
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex items-center justify-between">
                  <input
                    ref={commentFileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => setPendingCommentFiles((prev) => [...prev, ...Array.from(e.target.files ?? [])])}
                  />
                  <Button variant="ghost" size="sm" onClick={() => commentFileInputRef.current?.click()}>
                    <Paperclip className="size-4" /> Attach
                  </Button>
                  <Button size="sm" loading={postingComment} disabledReason={commentEmpty ? "Enter a comment" : undefined} onClick={postComment}>
                    <Send className="size-4" /> Post comment
                  </Button>
                </div>
              </div>
            )}
            {canInternalNote && (
              <div className="flex flex-col gap-2">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Internal note</label>
                <RichTextEditor
                  ref={noteEditorRef}
                  placeholder="Vendor-only — never shown to the customer…"
                  ariaLabel="Internal note"
                  onEmptyChange={setNoteEmpty}
                />
                {pendingNoteFiles.length > 0 && (
                  <ul className="flex flex-col gap-1">
                    {pendingNoteFiles.map((f, i) => (
                      <li key={`${f.name}-${i}`} className="flex items-center justify-between gap-2 text-xs text-dark-500 dark:text-dark-400">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Paperclip className="size-3.5 shrink-0" aria-hidden />
                          <span className="truncate">{f.name}</span>
                        </span>
                        <button
                          type="button"
                          className="text-dark-400 hover:text-dark-700 dark:hover:text-dark-200"
                          onClick={() => setPendingNoteFiles((prev) => prev.filter((_, idx) => idx !== i))}
                        >
                          <X className="size-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="flex items-center justify-between">
                  <input
                    ref={noteFileInputRef}
                    type="file"
                    multiple
                    className="hidden"
                    onChange={(e) => setPendingNoteFiles((prev) => [...prev, ...Array.from(e.target.files ?? [])])}
                  />
                  {/* A closed ticket takes no new files, though the note itself is allowed. */}
                  {isClosed ? (
                    <span />
                  ) : (
                    <Button variant="ghost" size="sm" onClick={() => noteFileInputRef.current?.click()}>
                      <Paperclip className="size-4" /> Attach
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="secondary"
                    loading={postingNote}
                    disabledReason={noteEmpty ? "Enter a note" : undefined}
                    onClick={postNote}
                  >
                    <Lock className="size-4" /> Post internal note
                  </Button>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="mb-3 text-sm font-semibold text-dark-900 dark:text-dark-50">History</h2>
          <ol className="flex flex-col gap-4">
            {ticket.history.map((h) => (
              <li key={h.id} className="flex gap-3">
                <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
                  <FileText className="size-3.5" aria-hidden />
                </div>
                <div>
                  <p className="text-sm text-dark-900 dark:text-dark-50">{h.description}</p>
                  <p className="text-xs text-dark-400">{new Date(h.createdAt).toLocaleString()}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {pendingStatus && currentStatus && (
        <StatusChangeDialog
          title={`Change status to ${pendingStatus.name}`}
          kind={transitionKind(currentStatus, pendingStatus) as "resolve" | "close" | "reject" | "reopen"}
          loading={changingStatus}
          onCancel={() => setPendingStatus(null)}
          onSubmit={(details) => void applyStatus(pendingStatus.id, details)}
        />
      )}

      {showEdit && (
        <div className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/40 px-4 py-8">
          <div className="w-full max-w-2xl rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Edit ticket</h2>
            <form onSubmit={handleSubmit(onEdit)} className="mt-4 flex max-h-[70vh] flex-col gap-4 overflow-y-auto pr-1" noValidate>
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Ticket type</label>
                  <select {...register("ticketTypeId")} className={selectClass}>
                    {options?.ticketTypes.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  {errors.ticketTypeId && <p className="text-sm text-red-600 dark:text-red-400">{errors.ticketTypeId.message}</p>}
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Category</label>
                  <select {...register("categoryId")} className={selectClass}>
                    <option value="">None</option>
                    {(options?.categories ?? [])
                      .filter((c) => !c.applicationId || c.applicationId === ticket.applicationId)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Module</label>
                  <select {...register("moduleId")} className={selectClass}>
                    <option value="">None</option>
                    {modules.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <FormField label="Summary" error={errors.summary?.message} {...register("summary")} />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Description</label>
                <textarea
                  rows={4}
                  {...register("description")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                />
                {errors.description && <p className="text-sm text-red-600 dark:text-red-400">{errors.description.message}</p>}
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Expected result</label>
                <textarea
                  rows={2}
                  {...register("expectedResult")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Actual result</label>
                <textarea
                  rows={2}
                  {...register("actualResult")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Steps to reproduce</label>
                <textarea
                  rows={3}
                  {...register("stepsToReproduce")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField label="Application version" {...register("applicationVersion")} />
                <FormField label="Environment" {...register("environment")} />
                <FormField label="Browser" {...register("browser")} />
                <FormField label="Operating system" {...register("operatingSystem")} />
                <FormField label="Device" {...register("device")} />
              </div>
              <ContextFieldInputs register={register} />
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Business impact</label>
                <textarea
                  rows={2}
                  {...register("businessImpact")}
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField label="Users affected" inputMode="numeric" error={errors.usersAffected?.message} {...register("usersAffected")} />
                <FormField label="Customer reference" {...register("customerReference")} />
              </div>
              <FormField label="Tags" hint="Comma-separated" {...register("tags")} />

              <div className="mt-2 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setShowEdit(false)}>
                  Cancel
                </Button>
                <Button type="submit" loading={isSubmitting}>
                  Save changes
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showEscalate && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl dark:bg-dark-800">
            <h2 className="text-base font-semibold text-dark-900 dark:text-dark-50">Escalate ticket</h2>
            <div className="mt-4 flex flex-col gap-4">
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Target support group</label>
                <select value={escalateTargetGroupId} onChange={(e) => setEscalateTargetGroupId(e.target.value)} className={selectClass}>
                  <option value="">Select a support group…</option>
                  {options?.supportGroups
                    .filter((g) => g.id !== ticket.supportGroupId)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.supportLevelName} — {g.name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex flex-col gap-1">
                <label className="text-sm font-medium text-dark-700 dark:text-dark-200">Reason</label>
                <textarea
                  rows={3}
                  value={escalateNotes}
                  onChange={(e) => setEscalateNotes(e.target.value)}
                  placeholder="Why this ticket is being escalated…"
                  className="rounded-md border border-dark-300 bg-white px-3 py-2 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500 dark:border-dark-600 dark:bg-dark-800 dark:text-dark-50"
                />
              </div>
              <div className="mt-2 flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setShowEscalate(false)}>
                  Cancel
                </Button>
                <Button
                  loading={escalating}
                  disabledReason={
                    !escalateTargetGroupId ? "Select a support group" : !escalateNotes.trim() ? "Enter the reason for escalating" : undefined
                  }
                  onClick={submitEscalate}
                >
                  Escalate
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title="Delete attachment"
        description={deleteTarget ? `Delete "${deleteTarget.fileName}"? This cannot be undone.` : ""}
        loading={deletingAttachment}
        onConfirm={confirmDeleteAttachment}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDeleteModal
        open={deleteCommentTarget !== null}
        title="Delete comment"
        description="Delete this comment? This cannot be undone."
        loading={deletingComment}
        onConfirm={confirmDeleteComment}
        onCancel={() => setDeleteCommentTarget(null)}
      />
    </AppLayout>
  );
}
