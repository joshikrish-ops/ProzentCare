import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { ArrowLeft, Check, CheckCircle2, Download, FileText, MessageSquare, Paperclip, Pencil, RotateCcw, Send, Trash2, X } from "lucide-react";
import { PortalLayout } from "../../layouts/PortalLayout";
import { Button } from "../../components/ui/Button";
import { ConfirmDeleteModal } from "../../components/ui/ConfirmDeleteModal";
import { RichTextEditor } from "../../components/ui/RichTextEditor";
import { StatusChangeDialog } from "../../components/tickets/StatusChangeDialog";
import { ContextSection, ResolutionSection } from "../../components/tickets/TicketExtras";
import type { RichTextEditorHandle } from "../../components/ui/RichTextEditor";
import { useToast } from "../../components/ui/Toast";
import { SlaPanel } from "../../components/sla/SlaPanel";
import { usePortalAuthStore } from "../../store/portalAuth.store";
import { ticketsService } from "../../services/tickets.service";
import { getApiErrorMessage } from "../../services/api";
import type { TicketDto } from "../../types/ticket";
import { PortalPhase3Panels } from "../../components/phase3/PortalPanels";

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

/** PRD §24.5: every field on the ticket, its attachments (with download), and its history as a timeline. */
export function TicketDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const toast = useToast();
  const currentUserId = usePortalAuthStore((s) => s.user?.id);

  const [ticket, setTicket] = useState<TicketDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [postingComment, setPostingComment] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [closing, setClosing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; fileName: string } | null>(null);
  const [deletingAttachment, setDeletingAttachment] = useState(false);

  // Round-2 gap-fix (Tier 4 #9 "Rich text") — uncontrolled composer, same
  // reasoning as the vendor-side TicketDetailPage.tsx's `commentEditorRef`.
  const commentEditorRef = useRef<RichTextEditorHandle>(null);
  const [commentEmpty, setCommentEmpty] = useState(true);
  const [pendingCommentFiles, setPendingCommentFiles] = useState<File[]>([]);
  const commentFileInputRef = useRef<HTMLInputElement>(null);

  // Round-2 gap-fix (Tier 1 #2 "Comment edit/delete") — a customer may only
  // edit/delete a comment they themselves wrote; the backend re-enforces
  // this regardless of what the UI shows (tickets.controller.ts's
  // `updateComment`/`deleteComment`). There is no permission table for a
  // TenantUser (see TenantUser.ts), so authorship is the only gate here.
  const editEditorRef = useRef<RichTextEditorHandle>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [askReopen, setAskReopen] = useState(false);
  const [editEmpty, setEditEmpty] = useState(false);
  const [savingCommentEdit, setSavingCommentEdit] = useState(false);
  const [deleteCommentTarget, setDeleteCommentTarget] = useState<string | null>(null);
  const [deletingComment, setDeletingComment] = useState(false);

  useEffect(() => {
    if (!id) return;
    (async () => {
      setLoading(true);
      try {
        const data = await ticketsService.getById(id);
        setTicket(data);
      } catch (err) {
        toast.show("error", getApiErrorMessage(err, "Failed to load this ticket"));
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const download = async (attachmentId: string, fileName: string) => {
    if (!id) return;
    setDownloadingId(attachmentId);
    try {
      await ticketsService.downloadAttachment(id, attachmentId, fileName);
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to download this attachment"));
    } finally {
      setDownloadingId(null);
    }
  };

  /** PRD gap-fix (§5/§6/US-020) — only shown/enabled once the ticket is resolved or closed; backend re-validates eligibility regardless. */
  const reopen = async (reason: string) => {
    if (!id) return;
    setReopening(true);
    try {
      const updated = await ticketsService.reopen(id, reason);
      setTicket(updated);
      setAskReopen(false);
      toast.show("success", "Ticket reopened");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to reopen this ticket"));
    } finally {
      setReopening(false);
    }
  };

  /** Round-2 gap-fix (Tier 1 #1) — only shown/enabled while the ticket's status is "Resolved"; backend re-validates eligibility regardless. */
  const confirmResolution = async () => {
    if (!id) return;
    setClosing(true);
    try {
      const updated = await ticketsService.close(id);
      setTicket(updated);
      toast.show("success", "Ticket closed");
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to close this ticket"));
    } finally {
      setClosing(false);
    }
  };

  const confirmDeleteAttachment = async () => {
    if (!id || !deleteTarget) return;
    setDeletingAttachment(true);
    try {
      await ticketsService.deleteAttachment(id, deleteTarget.id);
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
    if (!id || !commentEditorRef.current || commentEditorRef.current.isEmpty()) return;
    setPostingComment(true);
    try {
      const html = commentEditorRef.current.getHtml();
      const comment = await ticketsService.addComment(id, html);
      // Round-2 gap-fix (Tier 4 #8) — any files picked alongside this
      // comment are uploaded as a second call scoped to the comment's own
      // id; that call returns the whole ticket (already including the new
      // comment), so it replaces state wholesale instead of appending.
      if (pendingCommentFiles.length > 0) {
        const updated = await ticketsService.uploadAttachments(id, pendingCommentFiles, comment.id);
        setTicket(updated);
        setPendingCommentFiles([]);
      } else {
        setTicket((prev) => (prev ? { ...prev, comments: [...prev.comments, comment] } : prev));
      }
      commentEditorRef.current.clear();
    } catch (err) {
      toast.show("error", getApiErrorMessage(err, "Failed to post your comment"));
    } finally {
      setPostingComment(false);
    }
  };

  /** Round-2 gap-fix (Tier 1 #2 "Comment edit") — see tickets.controller.ts's `updateComment` for the author-restriction the backend re-enforces regardless of what the UI shows. */
  const startEditComment = (commentId: string) => {
    setEditEmpty(false);
    setEditingCommentId(commentId);
  };
  const cancelEditComment = () => setEditingCommentId(null);

  const saveEditComment = async (commentId: string) => {
    if (!id || !editEditorRef.current || editEditorRef.current.isEmpty()) return;
    setSavingCommentEdit(true);
    try {
      const updated = await ticketsService.updateComment(id, commentId, editEditorRef.current.getHtml());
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
    if (!id || !deleteCommentTarget) return;
    setDeletingComment(true);
    try {
      await ticketsService.deleteComment(id, deleteCommentTarget);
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

  if (loading) {
    return (
      <PortalLayout title="Ticket">
        <p className="text-sm text-dark-500 dark:text-dark-400">Loading…</p>
      </PortalLayout>
    );
  }

  if (!ticket) {
    return (
      <PortalLayout title="Ticket">
        <p className="text-sm text-dark-500 dark:text-dark-400">Ticket not found.</p>
      </PortalLayout>
    );
  }

  // `closedAt` is set exactly while the ticket is closed (PRD §67: read-only until reopened).
  return (
    <PortalLayout
      title={ticket.ticketNumber}
      subtitle={ticket.summary}
      actions={
        <div className="flex items-center gap-2">
          {/* Round-2 gap-fix (Tier 1 #1) — only while "Resolved" (not yet closed); mirrors the Reopen button below. */}
          {ticket.statusCode === "RESOLVED" && (
            <Button variant="secondary" loading={closing} onClick={confirmResolution}>
              <CheckCircle2 className="size-4" /> Confirm & close
            </Button>
          )}
          {Boolean(ticket.resolvedAt || ticket.closedAt) && (
            <Button variant="secondary" loading={reopening} onClick={() => setAskReopen(true)}>
              <RotateCcw className="size-4" /> Reopen ticket
            </Button>
          )}
          <Button variant="secondary" onClick={() => navigate("/portal/tickets")}>
            <ArrowLeft className="size-4" /> Back to tickets
          </Button>
        </div>
      }
    >
      <div className="mx-auto flex max-w-3xl flex-col gap-6">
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
          {ticket.assignedToName && (
            <span className="rounded-full bg-dark-100 px-3 py-1 text-sm font-medium text-dark-700 dark:bg-dark-800 dark:text-dark-200">
              Assigned to {ticket.assignedToName}
            </span>
          )}
          <span className="ml-auto text-xs text-dark-400">Created {new Date(ticket.createdAt).toLocaleString()}</span>
        </section>

        <SlaPanel sla={ticket.sla} />

        <ResolutionSection ticket={ticket} />

        <PortalPhase3Panels ticket={ticket} onChanged={() => void ticketsService.getById(ticket.id).then(setTicket)} />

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
              {ticket.expectedResult && (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-dark-400 dark:text-dark-500">Expected result</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-sm text-dark-900 dark:text-dark-50">{ticket.expectedResult}</dd>
                </div>
              )}
              {ticket.actualResult && (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-dark-400 dark:text-dark-500">Actual result</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-sm text-dark-900 dark:text-dark-50">{ticket.actualResult}</dd>
                </div>
              )}
              {ticket.stepsToReproduce && (
                <div>
                  <dt className="text-xs font-medium uppercase tracking-wide text-dark-400 dark:text-dark-500">Steps to reproduce</dt>
                  <dd className="mt-0.5 whitespace-pre-wrap text-sm text-dark-900 dark:text-dark-50">{ticket.stepsToReproduce}</dd>
                </div>
              )}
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
              <Field label="Your reference" value={ticket.customerReference} />
              <Field label="Tags" value={ticket.tags} />
            </dl>
          </section>
        )}

        <ContextSection ticket={ticket} />

        <section className="rounded-lg border border-dark-200 bg-white p-5 dark:border-dark-700 dark:bg-dark-900">
          <h2 className="mb-3 text-sm font-semibold text-dark-900 dark:text-dark-50">Attachments</h2>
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
                      <Button variant="ghost" size="sm" loading={downloadingId === a.id} onClick={() => download(a.id, a.fileName)}>
                        <Download className="size-4" /> Download
                      </Button>
                      {/* PRD gap-fix (§23/§44): a customer may delete only an attachment they themselves uploaded — the backend re-enforces this regardless of what the UI shows. */}
                      {a.uploadedBy === currentUserId && !ticket.closedAt && (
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
          <h2 className="mb-3 text-sm font-semibold text-dark-900 dark:text-dark-50">Comments</h2>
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
                    <div className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-600 dark:bg-brand-950 dark:text-brand-300">
                      <MessageSquare className="size-3.5" aria-hidden />
                    </div>
                    <div className="min-w-0 flex-1 rounded-md bg-dark-50 px-3 py-2 dark:bg-dark-800">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-dark-900 dark:text-dark-50">
                          {c.authorName}
                          {c.updatedAt !== c.createdAt && <span className="ml-2 text-xs font-normal text-dark-400">(edited)</span>}
                        </span>
                        <span className="flex shrink-0 items-center gap-1">
                          <span className="text-xs text-dark-400">{new Date(c.createdAt).toLocaleString()}</span>
                          {/* Round-2 gap-fix (Tier 1 #2) — a customer may only edit/delete their own comment; the backend re-enforces this regardless of what the UI shows. */}
                          {!isEditing && isOwnComment && !ticket.closedAt && (
                            <Button variant="ghost" size="sm" onClick={() => startEditComment(c.id)} title="Edit">
                              <Pencil className="size-3.5" />
                            </Button>
                          )}
                          {!isEditing && isOwnComment && !ticket.closedAt && (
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
                              <Button variant="ghost" size="sm" loading={downloadingId === a.id} onClick={() => download(a.id, a.fileName)}>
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
          {ticket.closedAt ? (
            <p className="text-sm text-dark-500 dark:text-dark-400">This ticket is closed. Reopen it to add a comment.</p>
          ) : (
          <div className="flex flex-col gap-2">
            <RichTextEditor ref={commentEditorRef} placeholder="Add a comment…" ariaLabel="Add a comment" onEmptyChange={setCommentEmpty} />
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
      {askReopen && (
        <StatusChangeDialog
          title="Reopen ticket"
          kind="reopen"
          loading={reopening}
          onCancel={() => setAskReopen(false)}
          onSubmit={(details) => void reopen(details.reopenReason!.trim())}
        />
      )}
    </PortalLayout>
  );
}
