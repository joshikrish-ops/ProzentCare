import type { ReactNode } from "react";
import { LogOut, Ticket, PlusCircle, LayoutDashboard, UserCircle, Users, BarChart3 } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import clsx from "clsx";
import { usePortalAuthStore } from "../store/portalAuth.store";
import { portalAuthService } from "../services/portalAuth.service";
import { useToast } from "../components/ui/Toast";
import { NotificationBell } from "../components/notifications/NotificationBell";
import { portalNotificationsService } from "../services/portalNotifications.service";

/**
 * Round-3 gap-fix (finding #2, Sprint 17) — PRD §4 grants "View Reports" to
 * BOTH tenant roles (Customer Admin ✓, Customer User "Limited"), so this
 * item lives in the base list, unlike `ADMIN_NAV_ITEM` below.
 */
const NAV_ITEMS = [
  { to: "/portal/dashboard", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/portal/tickets", label: "My Tickets", icon: Ticket, end: true },
  { to: "/portal/tickets/new", label: "New Ticket", icon: PlusCircle, end: true },
  { to: "/portal/reports", label: "Reports", icon: BarChart3, end: true },
];

/**
 * Round-3 gap-fix (customer-portal self-service user management) — Customer
 * Administrator only, per PRD §3.2/§4's "Manage Users" grant; a plain
 * Customer User never sees this item (and the route itself is separately
 * guarded — see App.tsx / RequireTenantRole).
 */
const ADMIN_NAV_ITEM = { to: "/portal/users", label: "Users", icon: Users, end: true };

/** The customer-portal counterpart to layouts/AppLayout.tsx — same title+subtitle+actions header recipe and sidebar shell. */
export function PortalLayout({ title, subtitle, actions, children }: { title: string; subtitle?: string; actions?: ReactNode; children: ReactNode }) {
  const user = usePortalAuthStore((s) => s.user);
  const clear = usePortalAuthStore((s) => s.clear);
  const navigate = useNavigate();
  const toast = useToast();
  const navItems = user?.role === "customer_admin" ? [...NAV_ITEMS, ADMIN_NAV_ITEM] : NAV_ITEMS;

  const handleLogout = async () => {
    try {
      await portalAuthService.logout();
    } catch {
      // Revoking server-side is best-effort — clear the local session either way.
    }
    clear();
    toast.show("info", "You have been signed out.");
    navigate("/portal/login", { replace: true });
  };

  return (
    <div className="flex h-full">
      <aside className="flex w-56 shrink-0 flex-col border-r border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <div className="flex h-14 items-center px-4 text-lg font-semibold text-brand-600 dark:text-brand-400">ProzentServe</div>
        <nav className="flex-1 space-y-1 px-2">
          {navItems.map((item) => (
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
          <p className="truncate text-xs text-dark-500 dark:text-dark-400">{user?.customerName}</p>
          {/* PRD gap-fix (§25/§26 "Profile" screen). */}
          <NavLink
            to="/portal/profile"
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
              fetchUnreadCount={portalNotificationsService.unreadCount}
              fetchList={portalNotificationsService.list}
              markRead={portalNotificationsService.markRead}
              markAllRead={portalNotificationsService.markAllRead}
              buildLink={(n) => (n.ticketId ? `/portal/tickets/${n.ticketId}` : null)}
            />
          </div>
        </header>
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}
