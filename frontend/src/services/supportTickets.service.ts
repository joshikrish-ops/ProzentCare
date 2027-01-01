import { api } from "./api";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { CreateTicketInput } from "./tickets.service";
import type { StatusChangeDetails, TicketCommentDto, TicketDto, TicketModuleOption } from "../types/ticket";
import type { AssignableUserDto, SupportQueueFilterParams, SupportQueueItemDto, SupportTicketFormOptionsDto } from "../types/supportTicket";

/**
 * The vendor-side counterpart to services/tickets.service.ts (portal) —
 * uses the `api` axios instance (vendor auth), hits `/support/tickets/*`
 * (backend support-tickets.routes.ts). Per-ticket actions are nested under
 * `/support/tickets/:customerId/:ticketId` because a support agent doesn't
 * know which tenant store a ticket lives in until the Ticket Queue row (or
 * a deep link) tells it — see that file's own doc comment.
 */
export const supportTicketsService = {
  /** PRD §25.2 Ticket Queue — cross-customer, backed by the master-store index. */
  async listQueue(params: SupportQueueFilterParams) {
    const res = await api.get<ApiSuccess<PaginatedResult<SupportQueueItemDto>>>("/support/tickets", { params });
    return res.data.data;
  },
  async listAssignableUsers() {
    const res = await api.get<ApiSuccess<AssignableUserDto[]>>("/support/tickets/assignable-users");
    return res.data.data;
  },
  async getFormOptions() {
    const res = await api.get<ApiSuccess<SupportTicketFormOptionsDto>>("/support/tickets/form-options");
    return res.data.data;
  },
  /** Round-3 gap-fix (finding #3, Sprint 18) — the vendor-side counterpart to services/tickets.service.ts's (portal) `getModulesForApplication`, for the Create Ticket form's Application -> Module cascade. */
  async getModulesForApplication(applicationId: string) {
    const res = await api.get<ApiSuccess<TicketModuleOption[]>>(`/support/tickets/form-options/applications/${applicationId}/modules`);
    return res.data.data;
  },
  /**
   * Round-3 gap-fix (finding #3, Sprint 18) — PRD §4 grants Support
   * Manager/Support Engineer ✓ for "Create Ticket," previously unreachable
   * from the vendor side. `customerId` is explicit (a vendor user isn't
   * pre-scoped to one tenant the way a portal caller is) — reuses the same
   * `CreateTicketInput` shape and multipart-with-attachments mechanics as
   * services/tickets.service.ts's own `create()`.
   */
  async create(customerId: string, input: CreateTicketInput, files: File[]) {
    const form = new FormData();
    Object.entries(input).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") form.append(key, String(value));
    });
    files.forEach((file) => form.append("attachments", file));

    const res = await api.post<ApiSuccess<TicketDto>>(`/support/tickets/${customerId}`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data.data;
  },
  async getById(customerId: string, ticketId: string) {
    const res = await api.get<ApiSuccess<TicketDto>>(`/support/tickets/${customerId}/${ticketId}`);
    return res.data.data;
  },
  /** PRD §25.3 "Edit" — every field optional; send only what the form changed. */
  async update(customerId: string, ticketId: string, input: Record<string, unknown>) {
    const res = await api.put<ApiSuccess<TicketDto>>(`/support/tickets/${customerId}/${ticketId}`, input);
    return res.data.data;
  },
  /** `assigneeId: null` unassigns — omitting it is not a valid "no change" request, see backend's assignTicketSchema. */
  async assign(customerId: string, ticketId: string, assigneeId: string | null) {
    const res = await api.patch<ApiSuccess<TicketDto>>(`/support/tickets/${customerId}/${ticketId}/assign`, { assigneeId });
    return res.data.data;
  },
  async changeStatus(customerId: string, ticketId: string, statusId: string, details: StatusChangeDetails = {}) {
    const res = await api.patch<ApiSuccess<TicketDto>>(`/support/tickets/${customerId}/${ticketId}/status`, { statusId, ...details });
    return res.data.data;
  },
  /** `reason` is required when the priority matrix is on and this differs from it. */
  async changePriority(customerId: string, ticketId: string, priorityId: string, reason?: string) {
    const res = await api.patch<ApiSuccess<TicketDto>>(`/support/tickets/${customerId}/${ticketId}/priority`, { priorityId, reason });
    return res.data.data;
  },
  async changeSeverity(customerId: string, ticketId: string, severityId: string) {
    const res = await api.patch<ApiSuccess<TicketDto>>(`/support/tickets/${customerId}/${ticketId}/severity`, { severityId });
    return res.data.data;
  },
  /** Manual escalation. The server requires `notes`, the reason. */
  async escalate(customerId: string, ticketId: string, targetSupportGroupId: string, notes: string) {
    const res = await api.patch<ApiSuccess<TicketDto>>(`/support/tickets/${customerId}/${ticketId}/escalate`, {
      targetSupportGroupId,
      notes,
    });
    return res.data.data;
  },
  /** Sprint 25 (Automatic Escalation) — the escalation-history panel's "Acknowledge" button; no body. */
  async acknowledgeEscalation(customerId: string, ticketId: string, escalationId: string) {
    const res = await api.patch<ApiSuccess<TicketDto>>(`/support/tickets/${customerId}/${ticketId}/escalations/${escalationId}/acknowledge`);
    return res.data.data;
  },
  /** Returns the new comment alone (backend tickets.service.ts's `addComment`), not the whole ticket — the caller already has the ticket open and just appends. */
  async addComment(customerId: string, ticketId: string, comment: string) {
    const res = await api.post<ApiSuccess<TicketCommentDto>>(`/support/tickets/${customerId}/${ticketId}/comments`, { comment });
    return res.data.data;
  },
  async addInternalNote(customerId: string, ticketId: string, comment: string) {
    const res = await api.post<ApiSuccess<TicketCommentDto>>(`/support/tickets/${customerId}/${ticketId}/internal-notes`, { comment });
    return res.data.data;
  },
  /** Round-2 gap-fix (Tier 1 #2 "Comment edit") — a support user may edit only a comment/internal note they themselves wrote (backend support-tickets.controller.ts's `updateComment`); a 403 surfaces as a normal thrown error. */
  async updateComment(customerId: string, ticketId: string, commentId: string, comment: string) {
    const res = await api.patch<ApiSuccess<TicketCommentDto>>(`/support/tickets/${customerId}/${ticketId}/comments/${commentId}`, { comment });
    return res.data.data;
  },
  /** Round-2 gap-fix (Tier 1 #2 "Comment delete") — same author-restriction as `updateComment`. */
  async deleteComment(customerId: string, ticketId: string, commentId: string) {
    await api.delete<ApiSuccess<{ message: string }>>(`/support/tickets/${customerId}/${ticketId}/comments/${commentId}`);
  },
  /**
   * New Gap 13 (Round-2 cross-check finding) — the vendor-side counterpart
   * to services/tickets.service.ts's (portal) `uploadAttachments`; gated on
   * `ATTACHMENT_UPLOAD` server-side (support-tickets.routes.ts). Optional
   * `commentId` scopes the file to one comment/internal note the same way
   * the portal upload does (Tier 4 #8).
   */
  async uploadAttachments(customerId: string, ticketId: string, files: File[], commentId?: string) {
    const form = new FormData();
    if (commentId) form.append("commentId", commentId);
    files.forEach((file) => form.append("attachments", file));
    const res = await api.post<ApiSuccess<TicketDto>>(`/support/tickets/${customerId}/${ticketId}/attachments`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data.data;
  },
  /** Incidental gap fixed alongside #2 — mirrors services/tickets.service.ts's (portal) `downloadAttachment` blob-then-synthetic-click pattern. */
  async downloadAttachment(customerId: string, ticketId: string, attachmentId: string, fileName: string) {
    const res = await api.get<Blob>(`/support/tickets/${customerId}/${ticketId}/attachments/${attachmentId}/download`, {
      responseType: "blob",
    });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
  /** PRD gap-fix (§23/§44) — requires the `ATTACHMENT_DELETE` permission; unrestricted by uploader on the vendor side (see backend support-tickets.controller.ts). */
  async deleteAttachment(customerId: string, ticketId: string, attachmentId: string) {
    await api.delete<ApiSuccess<{ message: string }>>(`/support/tickets/${customerId}/${ticketId}/attachments/${attachmentId}`);
  },
};
