import { portalApi } from "./portalApi";
import type { ApiSuccess } from "./api";
import type { PaginatedResult } from "../types/user";
import type { TicketCommentDto, TicketDto, TicketFormOptionsDto, TicketListItemDto, TicketModuleOption } from "../types/ticket";

export interface ListTicketsParams {
  page: number;
  pageSize: number;
  sortBy?: string;
  sortDir?: "ASC" | "DESC";
  search?: string;
  applicationId?: string;
  statusId?: string;
  priorityId?: string;
  severityId?: string;
  /** Round-3 gap-fix — parity with the vendor Queue's equivalent filters (PRD §24.4/§32). */
  ticketTypeId?: string;
  createdFrom?: string;
  createdTo?: string;
  updatedFrom?: string;
  updatedTo?: string;
}

/** Mirrors backend tickets.validation.ts's createTicketSchema — PRD §17 mandatory fields are applicationId/ticketTypeId/priorityId/severityId/summary/description, everything else optional. */
export interface CreateTicketInput {
  applicationId: string;
  moduleId?: string;
  ticketTypeId: string;
  categoryId?: string;
  summary: string;
  description: string;
  /** Optional when the priority matrix derives it from impact and urgency. */
  priorityId?: string;
  severityId: string;
  impact?: string;
  urgency?: string;
  priorityOverrideReason?: string;
  /** JSON object of custom field code to value. */
  customFields?: string;
  expectedResult?: string;
  actualResult?: string;
  stepsToReproduce?: string;
  applicationVersion?: string;
  environment?: string;
  browser?: string;
  operatingSystem?: string;
  device?: string;
  businessImpact?: string;
  usersAffected?: number;
  customerReference?: string;
  tags?: string;
  apiReference?: string;
  databaseReference?: string;
  errorMessage?: string;
  logReference?: string;
  businessProcess?: string;
  desiredResolutionDate?: string;
}

export const ticketsService = {
  async list(params: ListTicketsParams) {
    const res = await portalApi.get<ApiSuccess<PaginatedResult<TicketListItemDto>>>("/tickets", { params });
    return res.data.data;
  },
  async getById(id: string) {
    const res = await portalApi.get<ApiSuccess<TicketDto>>(`/tickets/${id}`);
    return res.data.data;
  },
  /** PRD §23: multipart/form-data so attachments ride alongside the ticket fields in one request — see backend upload.middleware.ts. */
  async create(input: CreateTicketInput, files: File[]) {
    const form = new FormData();
    Object.entries(input).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== "") form.append(key, String(value));
    });
    files.forEach((file) => form.append("attachments", file));

    const res = await portalApi.post<ApiSuccess<TicketDto>>("/tickets", form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data.data;
  },
  async getFormOptions() {
    const res = await portalApi.get<ApiSuccess<TicketFormOptionsDto>>("/tickets/form-options");
    return res.data.data;
  },
  /** Sprint 6 (PRD §20) — always public; the customer portal has no internal-note endpoint. Returns the new comment alone (backend tickets.service.ts's `addComment`), not the whole ticket — the caller already has the ticket open and just appends. */
  async addComment(ticketId: string, comment: string) {
    const res = await portalApi.post<ApiSuccess<TicketCommentDto>>(`/tickets/${ticketId}/comments`, { comment });
    return res.data.data;
  },
  /**
   * Round-2 gap-fix (Tier 4 #8 "Comment-level attachments") — the same
   * multipart route `create()` uses for a brand-new ticket's attachments,
   * reused here for attaching a file to an *existing* ticket (optionally
   * scoped to one comment via `commentId`, which rides alongside the files
   * as a plain multipart field — see backend upload.middleware.ts).
   */
  async uploadAttachments(ticketId: string, files: File[], commentId?: string) {
    const form = new FormData();
    if (commentId) form.append("commentId", commentId);
    files.forEach((file) => form.append("attachments", file));
    const res = await portalApi.post<ApiSuccess<TicketDto>>(`/tickets/${ticketId}/attachments`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return res.data.data;
  },
  /** Round-2 gap-fix (Tier 1 #2 "Comment edit") — backend restricts this to a comment the caller themselves authored (tickets.controller.ts's `updateComment`); a 403 surfaces as a normal thrown error. */
  async updateComment(ticketId: string, commentId: string, comment: string) {
    const res = await portalApi.patch<ApiSuccess<TicketCommentDto>>(`/tickets/${ticketId}/comments/${commentId}`, { comment });
    return res.data.data;
  },
  /** Round-2 gap-fix (Tier 1 #2 "Comment delete") — same author-restriction as `updateComment`. */
  async deleteComment(ticketId: string, commentId: string) {
    await portalApi.delete<ApiSuccess<{ message: string }>>(`/tickets/${ticketId}/comments/${commentId}`);
  },
  async getModulesForApplication(applicationId: string) {
    const res = await portalApi.get<ApiSuccess<TicketModuleOption[]>>(`/tickets/form-options/applications/${applicationId}/modules`);
    return res.data.data;
  },
  /**
   * A plain `<a href>` can't carry the portal's Bearer token, so the file is
   * fetched as a blob through the authenticated `portalApi` instance first,
   * then handed to the browser via a throwaway object URL + synthetic click
   * — the standard pattern for downloading an auth-gated file.
   */
  async downloadAttachment(ticketId: string, attachmentId: string, fileName: string) {
    const res = await portalApi.get<Blob>(`/tickets/${ticketId}/attachments/${attachmentId}/download`, {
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
  /** PRD gap-fix (§23/§44) — backend restricts this to attachments the caller themselves uploaded (tickets.controller.ts's `deleteAttachment`); a 403 surfaces as a normal thrown error for the caller to handle. */
  async deleteAttachment(ticketId: string, attachmentId: string) {
    await portalApi.delete<ApiSuccess<{ message: string }>>(`/tickets/${ticketId}/attachments/${attachmentId}`);
  },
  /** PRD gap-fix (§5/§6/US-020) — only valid when the ticket is currently resolved or closed; backend returns 400 `TICKET_NOT_ELIGIBLE_FOR_REOPEN` otherwise. Returns the updated ticket, mirroring `changeStatus`-style endpoints elsewhere in the app. */
  async reopen(ticketId: string, reason: string) {
    const res = await portalApi.post<ApiSuccess<TicketDto>>(`/tickets/${ticketId}/reopen`, { reason });
    return res.data.data;
  },
  /** Round-2 gap-fix (Tier 1 #1) — only valid when the ticket's status is "Resolved" (not already closed); backend returns 400 `TICKET_NOT_ELIGIBLE_FOR_CLOSE` otherwise. */
  async close(ticketId: string) {
    const res = await portalApi.post<ApiSuccess<TicketDto>>(`/tickets/${ticketId}/close`);
    return res.data.data;
  },
};
