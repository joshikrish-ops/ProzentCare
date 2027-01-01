import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "./pages/auth/Login";
import { ForgotPasswordPage } from "./pages/auth/ForgotPassword";
import { ResetPasswordPage } from "./pages/auth/ResetPassword";
import { DashboardPage } from "./pages/DashboardPage";
import { UsersPage } from "./pages/admin/UsersPage";
import { RolesPage } from "./pages/admin/RolesPage";
import { CustomersPage } from "./pages/admin/CustomersPage";
import { CustomerUsersPage } from "./pages/admin/CustomerUsersPage";
import { ApplicationsPage } from "./pages/admin/ApplicationsPage";
import { ApplicationModulesPage } from "./pages/admin/ApplicationModulesPage";
import { ConfigurationPage } from "./pages/admin/ConfigurationPage";
import { TicketQueuePage, MyTicketsPage, AdvancedSearchPage, AtRiskQueuePage } from "./pages/admin/TicketQueuePage";
import { TicketDetailPage } from "./pages/admin/TicketDetailPage";
// Round-3 gap-fix (finding #3, Sprint 18) — aliased to avoid colliding with
// the portal's own CreateTicketPage import below (same component name, two
// different flows: customer self-service vs. vendor creating on a customer's
// behalf).
import { CreateTicketPage as SupportCreateTicketPage } from "./pages/admin/CreateTicketPage";
import { ReportsPage } from "./pages/admin/ReportsPage";
import { AuditLogPage } from "./pages/admin/AuditLogPage";
import { EmailTemplatesPage } from "./pages/admin/EmailTemplatesPage";
import { BusinessCalendarsPage } from "./pages/admin/BusinessCalendarsPage";
import { SlaPoliciesPage } from "./pages/admin/SlaPoliciesPage";
import { SupportRoutingPage } from "./pages/admin/SupportRoutingPage";
import { ProfilePage } from "./pages/admin/ProfilePage";
import { WorkflowsPage } from "./pages/admin/phase3/WorkflowsPage";
import { ApprovalsPage } from "./pages/admin/phase3/ApprovalsPage";
import { RulesPage } from "./pages/admin/phase3/RulesPage";
import { FormsPage } from "./pages/admin/phase3/FormsPage";
import { MonitoringPage } from "./pages/admin/phase3/MonitoringPage";
import { ProtectedRoute, RequirePermission } from "./routes/ProtectedRoute";
import { PortalProtectedRoute, RequireTenantRole } from "./routes/PortalProtectedRoute";
import { PortalLoginPage } from "./pages/portal/PortalLoginPage";
import { CustomerDashboardPage } from "./pages/portal/CustomerDashboardPage";
import { TicketsListPage } from "./pages/portal/TicketsListPage";
import { CreateTicketPage } from "./pages/portal/CreateTicketPage";
import { TicketDetailsPage } from "./pages/portal/TicketDetailsPage";
import { PortalUsersPage } from "./pages/portal/PortalUsersPage";
import { PortalReportsPage } from "./pages/portal/PortalReportsPage";
import { PortalProfilePage } from "./pages/portal/ProfilePage";
import { PortalForgotPasswordPage } from "./pages/portal/PortalForgotPasswordPage";
import { PortalResetPasswordPage } from "./pages/portal/PortalResetPasswordPage";

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        <Route
          path="/"
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/workflows"
          element={
            <ProtectedRoute>
              <RequirePermission code="WORKFLOW_VIEW">
                <WorkflowsPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/approvals"
          element={
            <ProtectedRoute>
              <RequirePermission code="APPROVAL_VIEW">
                <ApprovalsPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/rules"
          element={
            <ProtectedRoute>
              <RequirePermission code="BUSINESS_RULE_VIEW">
                <RulesPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/forms"
          element={
            <ProtectedRoute>
              <RequirePermission code="FORM_VIEW">
                <FormsPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/workflow-monitoring"
          element={
            <ProtectedRoute>
              <RequirePermission code="WORKFLOW_EXECUTION_VIEW">
                <MonitoringPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />

        <Route
          path="/admin/sla-policies"
          element={
            <ProtectedRoute>
              <RequirePermission code="SLA_VIEW">
                <SlaPoliciesPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute>
              <RequirePermission code="USER_VIEW">
                <UsersPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/roles"
          element={
            <ProtectedRoute>
              <RequirePermission code="ROLE_VIEW">
                <RolesPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/customers"
          element={
            <ProtectedRoute>
              <RequirePermission code="CUSTOMER_VIEW">
                <CustomersPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/customers/:customerId/users"
          element={
            <ProtectedRoute>
              <RequirePermission code="CUSTOMER_USER_VIEW">
                <CustomerUsersPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/applications"
          element={
            <ProtectedRoute>
              <RequirePermission code="APPLICATION_VIEW">
                <ApplicationsPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/applications/:applicationId/modules"
          element={
            <ProtectedRoute>
              <RequirePermission code="APPLICATION_VIEW">
                <ApplicationModulesPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/config"
          element={
            <ProtectedRoute>
              <RequirePermission code="CONFIG_VIEW">
                <ConfigurationPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        {/* Sprint 20 — Business Calendar CRUD (development plan §2). */}
        <Route
          path="/admin/business-calendars"
          element={
            <ProtectedRoute>
              <RequirePermission code="CALENDAR_VIEW">
                <BusinessCalendarsPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        {/* Sprint 24 (L1/L2/L3) — Support Levels/Groups/Members admin UI. */}
        <Route
          path="/admin/support-routing"
          element={
            <ProtectedRoute>
              <RequirePermission code="SUPPORT_GROUP_VIEW">
                <SupportRoutingPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />

        {/* Sprint 6: the support portal's Ticket Queue (PRD §25.2) and Support Ticket Details (§25.3), nested under the ticket's own customer — see support-tickets.routes.ts. */}
        <Route
          path="/admin/tickets"
          element={
            <ProtectedRoute>
              <RequirePermission code="TICKET_VIEW">
                <TicketQueuePage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        {/* Round-3 gap-fix (finding #3, Sprint 18) — vendor "Create Ticket on behalf of a customer"; must be registered before the :customerId/:ticketId route below since "new" would otherwise be captured there is not a risk here (different segment counts), but is placed here for readability alongside the rest of the ticket routes. */}
        <Route
          path="/admin/tickets/new"
          element={
            <ProtectedRoute>
              <RequirePermission code="TICKET_CREATE">
                <SupportCreateTicketPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/tickets/:customerId/:ticketId"
          element={
            <ProtectedRoute>
              <RequirePermission code="TICKET_VIEW">
                <TicketDetailPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        {/* PRD gap-fix (§26 "My Tickets", distinct from the Queue) — see TicketQueuePage.tsx's `MyTicketsPage` wrapper. */}
        <Route
          path="/admin/my-tickets"
          element={
            <ProtectedRoute>
              <RequirePermission code="TICKET_VIEW">
                <MyTicketsPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        {/* Round-2 gap-fix (Tier 4 #11) — see TicketQueuePage.tsx's `AdvancedSearchPage` wrapper. */}
        <Route
          path="/admin/advanced-search"
          element={
            <ProtectedRoute>
              <RequirePermission code="TICKET_VIEW">
                <AdvancedSearchPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        {/* Sprint 23 (SLA UI) — see TicketQueuePage.tsx's `AtRiskQueuePage` wrapper. */}
        <Route
          path="/admin/tickets/at-risk"
          element={
            <ProtectedRoute>
              <RequirePermission code="TICKET_VIEW">
                <AtRiskQueuePage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />

        {/* Sprint 9: cross-customer reports (PRD §31) and the master-store audit trail (PRD §33). */}
        <Route
          path="/admin/reports"
          element={
            <ProtectedRoute>
              <RequirePermission code="REPORT_VIEW">
                <ReportsPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/audit-log"
          element={
            <ProtectedRoute>
              <RequirePermission code="AUDIT_VIEW">
                <AuditLogPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />
        {/* PRD gap-fix (§31/§36 "Configurable templates"). */}
        <Route
          path="/admin/email-templates"
          element={
            <ProtectedRoute>
              <RequirePermission code="EMAIL_TEMPLATE_VIEW">
                <EmailTemplatesPage />
              </RequirePermission>
            </ProtectedRoute>
          }
        />

        {/* PRD gap-fix (§25/§26 "Profile" screen) — no permission gate: every authenticated user manages their own profile. */}
        <Route
          path="/admin/profile"
          element={
            <ProtectedRoute>
              <ProfilePage />
            </ProtectedRoute>
          }
        />

        {/* Sprint 5: the customer support portal — its own tenant-token auth (PortalProtectedRoute/portalAuth.store.ts), entirely separate from the vendor session above. */}
        <Route path="/portal/login" element={<PortalLoginPage />} />
        {/* Round-2 gap-fix (New Gap 12) */}
        <Route path="/portal/forgot-password" element={<PortalForgotPasswordPage />} />
        <Route path="/portal/reset-password" element={<PortalResetPasswordPage />} />
        <Route path="/portal" element={<Navigate to="/portal/dashboard" replace />} />
        <Route
          path="/portal/dashboard"
          element={
            <PortalProtectedRoute>
              <CustomerDashboardPage />
            </PortalProtectedRoute>
          }
        />
        <Route
          path="/portal/tickets"
          element={
            <PortalProtectedRoute>
              <TicketsListPage />
            </PortalProtectedRoute>
          }
        />
        <Route
          path="/portal/tickets/new"
          element={
            <PortalProtectedRoute>
              <CreateTicketPage />
            </PortalProtectedRoute>
          }
        />
        <Route
          path="/portal/tickets/:id"
          element={
            <PortalProtectedRoute>
              <TicketDetailsPage />
            </PortalProtectedRoute>
          }
        />
        {/* PRD gap-fix (§25/§26 "Profile" screen) — the portal counterpart to /admin/profile. */}
        <Route
          path="/portal/profile"
          element={
            <PortalProtectedRoute>
              <PortalProfilePage />
            </PortalProtectedRoute>
          }
        />
        {/* Round-3 gap-fix (customer-portal self-service user management, PRD §3.2/§4) — Customer Administrator only. */}
        <Route
          path="/portal/users"
          element={
            <PortalProtectedRoute>
              <RequireTenantRole role="customer_admin">
                <PortalUsersPage />
              </RequireTenantRole>
            </PortalProtectedRoute>
          }
        />
        {/* Round-3 gap-fix (finding #2, PRD §4 "View Reports") — both tenant roles, no RequireTenantRole wrapper; "Limited" scoping for Customer User is enforced server-side. */}
        <Route
          path="/portal/reports"
          element={
            <PortalProtectedRoute>
              <PortalReportsPage />
            </PortalProtectedRoute>
          }
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
