import type { ReactNode } from "react";
import { LogOut, Users, LayoutDashboard, Building2, AppWindow, Settings, Ticket, UserCheck, FileBarChart, ScrollText, UserCircle, Mail, ShieldCheck, Search, CalendarDays, AlertTriangle, Network, Timer, Workflow, CheckSquare, Zap, FormInput, Activity } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import clsx from "clsx";
import { useAuthStore } from "../store/auth.store";
import { authService } from "../services/auth.service";
import { useToast } from "../components/ui/Toast";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { notificationsService } from "../services/notifications.service";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/tickets", label: "Ticket Queue", icon: Ticket, permission: "TICKET_VIEW" },
  { to: "/admin/tickets/at-risk", label: "At Risk", icon: AlertTriangle, permission: "TICKET_VIEW" },
  { to: "/admin/my-tickets", label: "My Tickets", icon: UserCheck, permission: "TICKET_VIEW" },
  { to: "/admin/advanced-search", label: "Advanced Search", icon: Search, permission: "TICKET_VIEW" },
  { to: "/admin/customers", label: "Customers", icon: Building2, permission: "CUSTOMER_VIEW" },
  { to: "/admin/users", label: "Users", icon: Users, permission: "USER_VIEW" },
  { to: "/admin/roles", label: "Roles", icon: ShieldCheck, permission: "ROLE_VIEW" },
  { to: "/admin/applications", label: "Applications", icon: AppWindow, permission: "APPLICATION_VIEW" },
  { to: "/admin/config", label: "Configuration", icon: Settings, permission: "CONFIG_VIEW" },
  { to: "/admin/business-calendars", label: "Business Calendars", icon: CalendarDays, permission: "CALENDAR_VIEW" },
  { to: "/admin/sla-policies", label: "SLA Policies", icon: Timer, permission: "SLA_VIEW" },
  { to: "/admin/support-routing", label: "Support Routing", icon: Network, permission: "SUPPORT_GROUP_VIEW" },
  { to: "/admin/approvals", label: "Approvals", icon: CheckSquare, permission: "APPROVAL_VIEW" },
  { to: "/admin/workflows", label: "Workflows", icon: Workflow, permission: "WORKFLOW_VIEW" },
  { to: "/admin/rules", label: "Rules and Routing", icon: Zap, permission: "BUSINESS_RULE_VIEW" },
  { to: "/admin/forms", label: "Forms and Fields", icon: FormInput, permission: "FORM_VIEW" },
  { to: "/admin/workflow-monitoring", label: "Monitoring", icon: Activity, permission: "WORKFLOW_EXECUTION_VIEW" },
  { to: "/admin/reports", label: "Reports", icon: FileBarChart, permission: "REPORT_VIEW" },
  { to: "/admin/audit-log", label: "Audit Log", icon: ScrollText, permission: "AUDIT_VIEW" },
  { to: "/admin/email-templates", label: "Email Templates", icon: Mail, permission: "EMAIL_TEMPLATE_VIEW" },
];

/**
 * Title+subtitle+action header recipe + a minimal sidebar (dev-standards
 * "layout-navigation"). Grows as Tickets land in later sprints. Customers
 * (Sprint 3) and Applications/Configuration (Sprint 4) each have their own
 * nested "manage" pages (/admin/customers/:id/users,
 * /admin/applications/:id/modules) reached from their list, not their own
 * nav item; Configuration is one page with five tabs (PRD §26.5), not five
 * nav items.
 */
export function AppLayout({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);
  const navigate = useNavigate();
  const toast = useToast();

  const handleLogout = async () => {
    try {
      await authService.logout();
    } catch {
      // Revoking server-side is best-effort — clear the local session either way.
    }
    // Navigate first, then clear the session. `ProtectedRoute.tsx` still has
    // its own defense against the two updates landing in separate renders
    // (see its doc comment) — this order is just the more sensible one on
    // its own merits, not load-bearing for that fix.
    navigate("/login", { replace: true });
    clear();
    toast.show("info", "You have been signed out.");
  };

  return (
    <div className="flex h-full">
      <aside className="flex w-56 shrink-0 flex-col border-r border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <div className="flex h-14 items-center px-4 text-lg font-semibold text-brand-600 dark:text-brand-400">ProzentServe</div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-2">
          {NAV_ITEMS.filter((item) => !item.permission || user?.permissions.includes(item.permission)).map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                clsx(
                  "flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium",
                  isActive
                    ? "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300"
                    : "text-dark-600 hover:bg-dark-100 dark:text-dark-300 dark:hover:bg-dark-800",
                )
              }
            >
              <item.icon className="size-4" aria-hidden />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-dark-200 p-3 dark:border-dark-700">
          <p className="truncate text-sm font-medium text-dark-900 dark:text-dark-50">
            {user?.firstName} {user?.lastName}
          </p>
          <p className="truncate text-xs text-dark-500 dark:text-dark-400">{user?.role.name}</p>
          {/* PRD gap-fix (§25/§26 "Profile" screen) — every authenticated user, no permission gate. */}
          <NavLink
            to="/admin/profile"
            className="mt-2 flex items-center gap-1.5 text-sm text-dark-500 hover:text-dark-900 dark:text-dark-400 dark:hover:text-dark-50"
          >
            <UserCircle className="size-4" /> My Profile
          </NavLink>
          <button
            onClick={handleLogout}
            className="mt-2 flex items-center gap-1.5 text-sm text-dark-500 hover:text-dark-900 dark:text-dark-400 dark:hover:text-dark-50"
          >
            <LogOut className="size-4" /> Sign out
          </button>
        </div>
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b border-dark-200 bg-white px-6 py-4 dark:border-dark-700 dark:bg-dark-900">
          <div>
            <h1 className="text-lg font-semibold text-dark-900 dark:text-dark-50">{title}</h1>
            {subtitle && <p className="text-sm text-dark-500 dark:text-dark-400">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-3">
            {actions}
            <NotificationBell
              fetchUnreadCount={notificationsService.unreadCount}
              fetchList={notificationsService.list}
              markRead={notificationsService.markRead}
              markAllRead={notificationsService.markAllRead}
              buildLink={(n) => (n.ticketId && n.customerId ? `/admin/tickets/${n.customerId}/${n.ticketId}` : null)}
            />
          </div>
        </header>
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}
