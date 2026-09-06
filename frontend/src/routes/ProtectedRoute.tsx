import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/auth.store";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const isAuthenticated = useAuthStore((s) => Boolean(s.accessToken && s.user));
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}

/**
 * Route-level permission gate — same granular check as `usePermission()`,
 * but for "you can't even land on this page" rather than "hide this
 * button." Renders nothing but a friendly message rather than the target
 * page when the permission is missing, instead of letting a 403 from the
 * API be the first sign something's wrong.
 */
export function RequirePermission({ code, children }: { code: string; children: ReactNode }) {
  const hasPermission = useAuthStore((s) => s.user?.permissions.includes(code) ?? false);
  if (!hasPermission) {
    return (
      <div className="p-8 text-center text-dark-600 dark:text-dark-300">
        You don't have permission to view this page.
      </div>
    );
  }
  return <>{children}</>;
}
