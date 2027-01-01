import type { ReactNode } from "react";
import { useEffect, useRef } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuthStore } from "../store/auth.store";

/**
 * `AppLayout.tsx`'s `handleLogout` clears the session and then explicitly
 * navigates to "/login" itself — but before that navigation's location
 * update is committed, this component still re-renders (once, sometimes
 * twice under StrictMode) with the OLD url and the NEW `isAuthenticated:
 * false`, because the router's location and the auth store are separate
 * subscriptions that don't necessarily land in one batched render. Left
 * alone, that extra render fired its own `<Navigate state={{from}}>` with
 * the page being logged out FROM, which then raced (and beat) the explicit
 * logout redirect — so the next person to sign in on this browser, even a
 * different, less-privileged user, got bounced straight to that old page
 * instead of the dashboard.
 *
 * `wasAuthenticated` distinguishes the two cases a "not authenticated"
 * render can mean: a session that just ended (this ref still holds `true`
 * on the render where `isAuthenticated` first flips to `false`, since the
 * effect that updates it hasn't committed yet) versus a page visited while
 * genuinely logged out, where remembering `from` so login can return here
 * is the whole point. This deliberately reads a ref during render — React's
 * "adjust state during rendering" pattern doesn't work here because it
 * re-runs the component with the new value before this render's output is
 * used, defeating the "give me last render's value" purpose a ref serves.
 */
export function ProtectedRoute({ children }: { children: ReactNode }) {
  const isAuthenticated = useAuthStore((s) => Boolean(s.accessToken && s.user));
  const location = useLocation();
  const wasAuthenticated = useRef(isAuthenticated);

  useEffect(() => {
    wasAuthenticated.current = isAuthenticated;
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    // oxlint-disable-next-line react/refs -- intentional: see doc comment above.
    const state = wasAuthenticated.current ? undefined : { from: location.pathname };
    return <Navigate to="/login" replace state={state} />;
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
