import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { usePortalAuthStore } from "../store/portalAuth.store";

/**
 * The customer-portal counterpart to ProtectedRoute.tsx — same shape, reads
 * the portal store, redirects to the portal's own login page.
 *
 * Round-3 gap-fix: this component was never updated with ProtectedRoute.tsx's
 * Sprint 9 `wasAuthenticated`-ref fix for the logout->re-login stale-render
 * race, even though PortalLayout.tsx's `handleLogout` has the exact same
 * `clear()` -> `navigate()` shape that originally triggered the bug on the
 * vendor side — see ProtectedRoute.tsx's doc comment for the full mechanism.
 */
export function PortalProtectedRoute({ children }: { children: ReactNode }) {
  const isAuthenticated = usePortalAuthStore((s) => Boolean(s.accessToken && s.user));
  const location = useLocation();
  const wasAuthenticated = useRef(isAuthenticated);

  useEffect(() => {
    wasAuthenticated.current = isAuthenticated;
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    // oxlint-disable-next-line react/refs -- intentional: see ProtectedRoute.tsx's doc comment.
    const state = wasAuthenticated.current ? undefined : { from: location.pathname };
    return <Navigate to="/portal/login" replace state={state} />;
  }
  return <>{children}</>;
}

/**
 * Round-3 gap-fix (customer-portal self-service user management) — the
 * tenant-side counterpart to ProtectedRoute.tsx's `RequirePermission`.
 * There's no permission set on a tenant user (see TenantUser.role's own
 * doc comment — a plain two-value role string, not real RBAC), so this is
 * a direct role-equality check rather than a permission-code lookup.
 */
export function RequireTenantRole({ role, children }: { role: "customer_admin" | "customer_user"; children: ReactNode }) {
  const hasRole = usePortalAuthStore((s) => s.user?.role === role);
  if (!hasRole) {
    return <div className="p-8 text-center text-dark-600 dark:text-dark-300">You don't have permission to view this page.</div>;
  }
  return <>{children}</>;
}
