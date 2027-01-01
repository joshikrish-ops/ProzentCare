/**
 * PRD §27's Phase 1 notification events, plus `PASSWORD_RESET` (§28 lists a
 * "Password Reset" template alongside the ticket-lifecycle ones, even
 * though it isn't itself a ticket event). One constant object, the same
 * "compile-time-checked, DB/seed is never involved" shape as
 * `constants/permissions.ts` — there is no `notification_types` table to
 * keep in sync with, since these drive template selection in code
 * (`notifications.templates.ts`), never a permission/RBAC check.
 *
 * `TICKET_UPDATED`/`TICKET_STATUS_CHANGED` are deliberately separate from
 * `TICKET_RESOLVED`/`TICKET_CLOSED`/`TICKET_REOPENED` — mirroring
 * `tickets.service.ts`'s own `changeStatus()` event-type branching (a
 * status change is "resolved"/"closed"/"reopened" only when the target
 * status's flags say so; anything else is the generic
 * `TICKET_STATUS_CHANGED`), so notification wording never re-derives that
 * branching independently and risks drifting from the ticket history text.
 */
export const NOTIFICATION_EVENTS = {
  TICKET_CREATED: "TICKET_CREATED",
  TICKET_ASSIGNED: "TICKET_ASSIGNED",
  TICKET_REASSIGNED: "TICKET_REASSIGNED",
  TICKET_UPDATED: "TICKET_UPDATED",
  COMMENT_ADDED: "COMMENT_ADDED",
  TICKET_STATUS_CHANGED: "TICKET_STATUS_CHANGED",
  TICKET_RESOLVED: "TICKET_RESOLVED",
  TICKET_CLOSED: "TICKET_CLOSED",
  TICKET_REOPENED: "TICKET_REOPENED",
  PASSWORD_RESET: "PASSWORD_RESET",
  /** PRD gap-fix (§9 "Pending" status) — sent when an admin creates a user with no password; reuses the same reset-token flow as `PASSWORD_RESET` (auth.service.ts's `issueAccountSetupInvite`), just with setup-flavored wording. */
  ACCOUNT_SETUP: "ACCOUNT_SETUP",
  /** Sprint 25 (Automatic Escalation) — a ticket is routed to a new support group, whether triggered manually (Sprint 24) or automatically by an `EscalationRule` reacting to an SLA warning/breach. Recipients are the target group's members, not a single assignee — see `notification.service.ts`'s `onTicketEscalated`. */
  TICKET_ESCALATED: "TICKET_ESCALATED",
  MANUAL_ESCALATION: "MANUAL_ESCALATION",
  AUTO_CLOSE_SCHEDULED: "AUTO_CLOSE_SCHEDULED",
  APPROVAL_REQUESTED: "APPROVAL_REQUESTED",
  APPROVAL_REMINDER: "APPROVAL_REMINDER",
  APPROVAL_DECIDED: "APPROVAL_DECIDED",
  WORKFLOW_NOTICE: "WORKFLOW_NOTICE",
  SLA_STARTED: "SLA_STARTED",
  SLA_WARNING: "SLA_WARNING",
  SLA_CRITICAL_WARNING: "SLA_CRITICAL_WARNING",
  SLA_BREACHED: "SLA_BREACHED",
  SLA_COMPLETED: "SLA_COMPLETED",
  SLA_PAUSED: "SLA_PAUSED",
  SLA_RESUMED: "SLA_RESUMED",
  SLA_NOT_ASSIGNED: "SLA_NOT_ASSIGNED",
} as const;

export type NotificationEvent = (typeof NOTIFICATION_EVENTS)[keyof typeof NOTIFICATION_EVENTS];

/** Which mailbox/"From" identity an email goes out under — see `email.service.ts`. */
export type EmailChannel = "vendor" | "customer";

export interface NotificationDto {
  id: string;
  type: string;
  title: string;
  message: string;
  ticketId: string | null;
  ticketNumber: string | null;
  /** Vendor-side notifications only (which customer the linked ticket belongs to) — always `null` for a customer's own notifications, since it's always their own customer. */
  customerId?: string | null;
  customerName?: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface UnreadCountDto {
  unreadCount: number;
}
