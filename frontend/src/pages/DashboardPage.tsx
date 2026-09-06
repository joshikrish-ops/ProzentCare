import { AppLayout } from "../layouts/AppLayout";
import { useAuthStore } from "../store/auth.store";

/** Placeholder — the real Customer/Support/Admin dashboards are Sprint 7. */
export function DashboardPage() {
  const user = useAuthStore((s) => s.user);
  return (
    <AppLayout title="Dashboard">
      <div className="rounded-lg border border-dark-200 bg-white p-6 dark:border-dark-700 dark:bg-dark-900">
        <p className="text-dark-600 dark:text-dark-300">
          Welcome, {user?.firstName}. Dashboards with KPI cards and charts land in Sprint 7 — this page is a placeholder
          confirming the authenticated shell (layout, nav, permission-gated menu) works end to end.
        </p>
      </div>
    </AppLayout>
  );
}
