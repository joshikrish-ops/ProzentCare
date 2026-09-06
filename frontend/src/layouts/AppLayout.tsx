import type { ReactNode } from "react";
import { LogOut, Users, LayoutDashboard } from "lucide-react";
import { NavLink, useNavigate } from "react-router-dom";
import clsx from "clsx";
import { useAuthStore } from "../store/auth.store";
import { authService } from "../services/auth.service";
import { useToast } from "../components/ui/Toast";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: LayoutDashboard, end: true },
  { to: "/admin/users", label: "Users", icon: Users, permission: "USER_VIEW" },
];

/**
 * Title+subtitle+action header recipe + a minimal sidebar (dev-standards
 * "layout-navigation"). Deliberately small in Sprint 1/2 — grows as
 * Customers/Applications/Tickets land in later sprints.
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
    clear();
    toast.show("info", "You have been signed out.");
    navigate("/login", { replace: true });
  };

  return (
    <div className="flex h-full">
      <aside className="flex w-56 shrink-0 flex-col border-r border-dark-200 bg-white dark:border-dark-700 dark:bg-dark-900">
        <div className="flex h-14 items-center px-4 text-lg font-semibold text-brand-600 dark:text-brand-400">ProzentCare</div>
        <nav className="flex-1 space-y-1 px-2">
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
          {actions}
        </header>
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}
