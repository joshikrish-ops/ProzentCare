import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Routes, Route, useLocation } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import { ProtectedRoute, RequirePermission } from "./ProtectedRoute";
import { useAuthStore } from "../store/auth.store";
import type { AuthenticatedUser } from "../types/auth";

const USER: AuthenticatedUser = {
  id: "u1",
  firstName: "Ada",
  lastName: "Admin",
  email: "ada@example.test",
  phone: null,
  role: { id: "r1", name: "Super Administrator" },
  permissions: ["TICKET_VIEW"],
};

function LoginPage() {
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;
  return <div>Login Page (from: {from ?? "none"})</div>;
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/protected"
          element={
            <ProtectedRoute>
              <div>Protected Content</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

/**
 * Sprint 10 regression coverage for the Sprint 9 logout/login redirect
 * race (development plan §7's Sprint 9 log entry, and
 * ProtectedRoute.tsx's own doc comment): logging out from a protected page
 * used to leave the NEXT login redirected straight back to that old page
 * instead of the dashboard, because this component's own stale-render
 * `<Navigate state={{from}}>` beat AppLayout's explicit logout redirect.
 * These tests exercise the fixed `wasAuthenticated` ref directly, without
 * needing a real backend or Playwright.
 */
describe("ProtectedRoute", () => {
  afterEach(() => {
    useAuthStore.setState({ accessToken: null, refreshToken: null, user: null });
  });

  it("renders the protected content when authenticated", () => {
    useAuthStore.setState({ accessToken: "tok", refreshToken: "ref", user: USER });
    renderAt("/protected");
    expect(screen.getByText("Protected Content")).toBeInTheDocument();
  });

  it("redirects to /login WITHOUT a 'from' when a session just ended (the bug's exact scenario)", async () => {
    useAuthStore.setState({ accessToken: "tok", refreshToken: "ref", user: USER });
    renderAt("/protected");
    expect(screen.getByText("Protected Content")).toBeInTheDocument();

    // Simulate AppLayout's handleLogout clearing the session while still on
    // the protected route — the exact trigger for the original bug.
    act(() => {
      useAuthStore.getState().clear();
    });

    expect(await screen.findByText("Login Page (from: none)")).toBeInTheDocument();
  });

  it("redirects to /login WITH the visited path as 'from' when the page is visited while genuinely logged out", async () => {
    // No prior authenticated render this time — `wasAuthenticated` starts
    // `false`, so this is the "remember where they were going" case the
    // fix must not break while fixing the logout case above.
    renderAt("/protected");
    expect(await screen.findByText("Login Page (from: /protected)")).toBeInTheDocument();
  });
});

describe("RequirePermission", () => {
  afterEach(() => {
    useAuthStore.setState({ accessToken: null, refreshToken: null, user: null });
  });

  it("renders children when the user's permission list includes the required code", () => {
    useAuthStore.setState({ accessToken: "tok", refreshToken: "ref", user: USER });
    render(
      <RequirePermission code="TICKET_VIEW">
        <div>Gated Content</div>
      </RequirePermission>,
    );
    expect(screen.getByText("Gated Content")).toBeInTheDocument();
  });

  it("renders the fallback message, not the children, when the permission is missing — deny-by-default", () => {
    useAuthStore.setState({ accessToken: "tok", refreshToken: "ref", user: USER });
    render(
      <RequirePermission code="ADMIN_ACCESS">
        <div>Gated Content</div>
      </RequirePermission>,
    );
    expect(screen.queryByText("Gated Content")).not.toBeInTheDocument();
    expect(screen.getByText(/don't have permission/i)).toBeInTheDocument();
  });

  it("denies by default when there is no user at all", () => {
    render(
      <RequirePermission code="TICKET_VIEW">
        <div>Gated Content</div>
      </RequirePermission>,
    );
    expect(screen.queryByText("Gated Content")).not.toBeInTheDocument();
  });
});
