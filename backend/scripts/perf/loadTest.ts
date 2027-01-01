/* eslint-disable no-console */
/**
 * Sprint 10 "Performance testing" — PRD §54's own list: concurrent users,
 * concurrent ticket creation, dashboard load, search performance, large
 * ticket history, attachment upload. This is a real load-generation script
 * against a REAL running backend (`npm run dev` / `npm start` on
 * `env.PORT`), not a synthetic benchmark — it exercises the actual HTTP
 * stack, connection pool, and (for the concurrent-creation case) the
 * exact row-lock-and-retry ticket-number counter the development plan's
 * §1.9 calls out as the one place a naive implementation would corrupt
 * data under real concurrency.
 *
 * Usage: start the backend (`npm run dev` in one terminal), then in
 * another: `npm run perf` (see package.json). Prints latency percentiles
 * per scenario and, for the concurrency scenario, whether every ticket
 * number came back unique (the actual correctness assertion — latency
 * numbers alone would miss a duplicate-number bug entirely).
 */
const BASE = process.env.PERF_BASE_URL ?? "http://localhost:4000/api/v1";
const SEED_EMAIL = process.env.SEED_SUPER_ADMIN_EMAIL ?? "admin@prozentcare.local";
const SEED_PASSWORD = process.env.SEED_SUPER_ADMIN_PASSWORD ?? "ChangeMe123!";

function percentile(sorted: number[], p: number): number {
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return sorted[idx];
}

function summarize(label: string, samples: number[]): void {
  const sorted = [...samples].sort((a, b) => a - b);
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  console.log(
    `  ${label}: n=${samples.length} min=${sorted[0].toFixed(1)}ms avg=${avg.toFixed(1)}ms p95=${percentile(sorted, 95).toFixed(1)}ms max=${sorted[sorted.length - 1].toFixed(1)}ms`,
  );
}

async function api(path: string, opts: RequestInit & { token?: string } = {}): Promise<{ status: number; body: any }> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...((opts.headers as Record<string, string>) ?? {}) };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  const res = await fetch(`${BASE}${path}`, { ...opts, headers });
  const body = await res.json().catch(() => undefined);
  return { status: res.status, body };
}

async function main() {
  console.log(`Sprint 10 performance test run against ${BASE}\n`);

  const login = await api("/auth/login", { method: "POST", body: JSON.stringify({ email: SEED_EMAIL, password: SEED_PASSWORD }) });
  if (login.status !== 200) throw new Error(`Login failed: ${login.status} ${JSON.stringify(login.body)}`);
  const adminToken: string = login.body.data.accessToken;
  const adminId: string = login.body.data.user.id;
  console.log("Logged in as Super Administrator.\n");

  // --- Reference data ---
  const [apps, types, priorities, severities] = await Promise.all([
    api("/applications?pageSize=100", { token: adminToken }),
    api("/config/ticket-types?pageSize=100", { token: adminToken }),
    api("/config/priorities?pageSize=100", { token: adminToken }),
    api("/config/severities?pageSize=100", { token: adminToken }),
  ]);
  let applicationId = apps.body.data.items[0]?.id;
  if (!applicationId) {
    const created = await api("/applications", { method: "POST", token: adminToken, body: JSON.stringify({ name: "Perf App", code: `PERF${Date.now()}` }) });
    applicationId = created.body.data.id;
  }
  const ticketTypeId = types.body.data.items[0].id;
  const priorityId = priorities.body.data.items[0].id;
  const severityId = severities.body.data.items[0].id;

  // --- Disposable tenant for this run ---
  const code = `PERF${Date.now().toString(36).toUpperCase()}`;
  const customer = await api("/customers", {
    method: "POST",
    token: adminToken,
    body: JSON.stringify({ name: `Perf run ${code}`, code, email: `${code.toLowerCase()}@example.test` }),
  });
  const customerId = customer.body.data.id;
  await api(`/customers/${customerId}/users`, {
    method: "POST",
    token: adminToken,
    body: JSON.stringify({ firstName: "Perf", lastName: "User", email: "perf@example.test", role: "customer_admin", password: "TestPass123" }),
  });
  const tenantLogin = await api("/auth/customer-login", { method: "POST", body: JSON.stringify({ customerCode: code, email: "perf@example.test", password: "TestPass123" }) });
  const tenantToken: string = tenantLogin.body.data.accessToken;
  console.log(`Provisioned disposable tenant ${code} for this run.\n`);

  // --- Scenario 1: concurrent ticket creation (PRD: "Concurrent ticket creation") ---
  const CONCURRENCY = Number(process.env.PERF_TICKET_CONCURRENCY ?? 20);
  console.log(`Scenario 1: ${CONCURRENCY} concurrent ticket creations from one tenant user`);
  const createTimings: number[] = [];
  const createResults = await Promise.all(
    Array.from({ length: CONCURRENCY }, async (_, i) => {
      const start = performance.now();
      const res = await api("/tickets", {
        method: "POST",
        token: tenantToken,
        body: JSON.stringify({
          applicationId,
          ticketTypeId,
          priorityId,
          severityId,
          summary: `Perf concurrent ticket ${i}`,
          description: "Load-test ticket.",
        }),
      });
      createTimings.push(performance.now() - start);
      return res;
    }),
  );
  const failedCreates = createResults.filter((r) => r.status !== 201);
  const ticketNumbers = createResults.filter((r) => r.status === 201).map((r) => r.body.data.ticketNumber);
  const uniqueTicketNumbers = new Set(ticketNumbers);
  summarize("ticket creation latency", createTimings);
  console.log(`  ${failedCreates.length} of ${CONCURRENCY} requests failed`);
  console.log(
    `  Uniqueness check: ${ticketNumbers.length} tickets created, ${uniqueTicketNumbers.size} unique numbers` +
      (ticketNumbers.length === uniqueTicketNumbers.size ? " — PASS, no duplicate ticket numbers under concurrency." : " — FAIL: DUPLICATE TICKET NUMBERS DETECTED."),
  );
  console.log();

  // --- Scenario 2: dashboard load under concurrent users ---
  console.log(`Scenario 2: ${CONCURRENCY} concurrent requests to the Admin dashboard (simulating concurrent users)`);
  const dashboardTimings: number[] = [];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      const start = performance.now();
      await api("/dashboards/admin", { token: adminToken });
      dashboardTimings.push(performance.now() - start);
    }),
  );
  summarize("dashboard load latency", dashboardTimings);
  console.log();

  // --- Scenario 3: search performance ---
  console.log(`Scenario 3: ${CONCURRENCY} concurrent customer-search requests`);
  const searchTimings: number[] = [];
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      const start = performance.now();
      await api(`/customers?search=${encodeURIComponent(code.slice(0, 4))}`, { token: adminToken });
      searchTimings.push(performance.now() - start);
    }),
  );
  summarize("customer search latency", searchTimings);
  console.log();

  // --- Scenario 4: large ticket history read ---
  console.log("Scenario 4: ticket detail read cost as history grows (large ticket history)");
  const ticketId = createResults.find((r) => r.status === 201)!.body.data.id;
  const HISTORY_EVENTS = Number(process.env.PERF_HISTORY_EVENTS ?? 30);
  for (let i = 0; i < HISTORY_EVENTS; i++) {
    await api(`/support/tickets/${customerId}/${ticketId}/comments`, { method: "POST", token: adminToken, body: JSON.stringify({ comment: `Perf comment ${i}` }) });
  }
  const historyTimings: number[] = [];
  for (let i = 0; i < 10; i++) {
    const start = performance.now();
    await api(`/support/tickets/${customerId}/${ticketId}`, { token: adminToken });
    historyTimings.push(performance.now() - start);
  }
  summarize(`ticket detail read latency (after +${HISTORY_EVENTS} history events)`, historyTimings);
  console.log();

  // --- Scenario 5: attachment upload ---
  console.log("Scenario 5: attachment upload latency (10 sequential 1MB uploads)");
  const uploadTimings: number[] = [];
  for (let i = 0; i < 10; i++) {
    const form = new FormData();
    // The server checks file content against the extension, so this needs a real PDF signature.
    const pdf = new Uint8Array(1024 * 1024);
    pdf.set(new TextEncoder().encode("%PDF-1.4\n"));
    form.append("attachments", new Blob([pdf]), `perf-${i}.pdf`);
    const start = performance.now();
    const res = await fetch(`${BASE}/tickets/${ticketId}/attachments`, { method: "POST", headers: { Authorization: `Bearer ${tenantToken}` }, body: form });
    await res.json().catch(() => undefined);
    if (res.status !== 201) throw new Error(`Attachment upload failed with ${res.status}`);
    uploadTimings.push(performance.now() - start);
  }
  summarize("1MB attachment upload latency", uploadTimings);
  console.log();

  // --- Cleanup ---
  await api(`/customers/${customerId}/status`, { method: "PATCH", token: adminToken, body: JSON.stringify({ status: "inactive" }) });
  console.log(`Deactivated disposable tenant ${code}. Done.`);
  void adminId;
}

main().catch((err) => {
  console.error("Performance run failed:", err);
  process.exit(1);
});
