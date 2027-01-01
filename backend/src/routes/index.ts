import { autoCloseRoutes, workflowRoutes } from "../modules/workflow/workflow.routes";
import { Router } from "express";
import { businessRuleRoutes, customFieldRoutes, monitoringRoutes, priorityMatrixRoutes, ticketFormRoutes } from "../modules/business-rules/phase3c.routes";
import { approvalDefinitionRoutes, approvalRoutes, delegationRoutes } from "../modules/approvals/approvals.routes";
import routingRoutes from "../modules/routing/routing.routes";
import authRoutes from "../modules/auth/auth.routes";
import usersRoutes from "../modules/users/users.routes";
import rolesRoutes from "../modules/roles/roles.routes";
import customersRoutes from "../modules/customers/customers.routes";
import applicationsRoutes from "../modules/applications/applications.routes";
import configRoutes from "../modules/config/config.routes";
import ticketsRoutes from "../modules/tickets/tickets.routes";
import supportTicketsRoutes from "../modules/support-tickets/support-tickets.routes";
import portalUsersRoutes from "../modules/portal-users/portal-users.routes";
import portalReportsRoutes from "../modules/portal-reports/portal-reports.routes";
import dashboardsRoutes from "../modules/dashboards/dashboards.routes";
import notificationsRoutes from "../modules/notifications/notifications.routes";
import reportsRoutes from "../modules/reports/reports.routes";
import reportsSlaRoutes from "../modules/reports/reports-sla.routes";
import auditLogRoutes from "../modules/audit/auditLog.routes";
import emailTemplatesRoutes from "../modules/emailTemplates/emailTemplates.routes";
import { supportLevelsRoutes } from "../modules/support-levels/support-levels.module";
import supportGroupsRoutes from "../modules/support-groups/support-groups.routes";
import slaPoliciesRoutes from "../modules/sla/sla-policies.routes";
import escalationRulesRoutes from "../modules/escalation-rules/escalation-rules.routes";
import businessCalendarsRoutes from "../modules/business-calendars/business-calendars.routes";

/**
 * The centralized mount table (dev-standards "API routes" standard): every
 * module's router is registered here, once, instead of being wired up
 * ad hoc in app.ts. Adding a module (Tickets in Sprint 5, ...) means one
 * new line here. Customers' own nested `/customers/:customerId/users`
 * routes, and Applications' own nested `/applications/:applicationId/
 * modules` routes, are mounted inside their own *.routes.ts, not here.
 */
const router = Router();

router.use("/auth", authRoutes);
router.use("/users", usersRoutes);
router.use("/roles", rolesRoutes);
router.use("/customers", customersRoutes);
router.use("/applications", applicationsRoutes);
router.use("/config", configRoutes);
router.use("/tickets", ticketsRoutes);
router.use("/support/tickets", supportTicketsRoutes);
// Round-3 gap-fix — customer-portal self-service user management (PRD §3.2/§4).
router.use("/portal/users", portalUsersRoutes);
// Round-3 gap-fix (finding #2) — customer-portal report viewing (PRD §4 "View Reports").
router.use("/portal/reports", portalReportsRoutes);
router.use("/dashboards", dashboardsRoutes);
router.use("/notifications", notificationsRoutes);
// Sprint 27 (Reports) — registered BEFORE the broader `/reports` mount so
// its own `SLA_REPORT_VIEW` gate applies instead of falling through to
// `reportsRoutes`'s blanket `REPORT_VIEW` check (see reports-sla.routes.ts's
// own doc comment for why the two report families use different permissions).
router.use("/reports/sla", reportsSlaRoutes);
router.use("/reports", reportsRoutes);
router.use("/audit-logs", auditLogRoutes);
router.use("/email-templates", emailTemplatesRoutes);
// Phase 2 — SLA Management & Escalation (development plan §2, Sprint 19).
router.use("/support-levels", supportLevelsRoutes);
router.use("/support-groups", supportGroupsRoutes);
router.use("/sla/policies", slaPoliciesRoutes);
router.use("/escalation/rules", escalationRulesRoutes);
// Sprint 20 — Business Calendar CRUD (development plan §2).
router.use("/business-calendars", businessCalendarsRoutes);
// Phase 3 — workflows and auto-close.
router.use("/workflows", workflowRoutes);
router.use("/settings/auto-close", autoCloseRoutes);
router.use("/approval-definitions", approvalDefinitionRoutes);
router.use("/approvals", approvalRoutes);
router.use("/approval-delegations", delegationRoutes);
router.use("/routing-rules", routingRoutes);
router.use("/business-rules", businessRuleRoutes);
router.use("/custom-fields", customFieldRoutes);
router.use("/ticket-forms", ticketFormRoutes);
router.use("/priority-matrix", priorityMatrixRoutes);
router.use("/", monitoringRoutes);

export default router;
