import jwt from "jsonwebtoken";
import request from "supertest";
import { API, authed, closeDb, getApp, initDb, loginSuperAdmin, loginCustomer, unique, AuthedVendor } from "./helpers";

/**
 * Sprint 10 "RBAC testing" + "Security testing", as real HTTP requests
 * against the live app, not just unit tests of `requirePermission()` in
 * isolation (test/permission.middleware.test.ts already covers that unit).
 * The development plan's own Sprint 10 note calls this out specifically:
 * "verifies the granular per-action booleans are enforced on the backend,
 * not just hidden in the UI — the single most common gap this pattern
 * exists to prevent."
 */
describe("Sprint 10: RBAC enforcement and security probes", () => {
  let admin: AuthedVendor;
  let readOnlyToken: string;

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();

    const roles = await request(getApp()).get(`${API}/roles`).set(authed(admin.accessToken));
    const readOnlyRole = roles.body.data.find((r: { name: string }) => r.name === "Read-Only User");
    expect(readOnlyRole).toBeTruthy();

    const email = `${unique("s10readonly")}@example.test`;
    const created = await request(getApp())
      .post(`${API}/users`)
      .set(authed(admin.accessToken))
      .send({ firstName: "Read", lastName: "Only", email, roleId: readOnlyRole.id, password: "TestPass123" });
    expect(created.status).toBe(201);

    const login = await request(getApp()).post(`${API}/auth/login`).send({ email, password: "TestPass123" });
    expect(login.status).toBe(200);
    readOnlyToken = login.body.data.accessToken;
    // Confirm the seeded role really does grant exactly the view-only set
    // this suite is about to rely on — a false assumption here would make
    // every "expect 403" below meaningless.
    expect(login.body.data.user.permissions).toEqual(expect.arrayContaining(["TICKET_VIEW", "CUSTOMER_VIEW", "REPORT_VIEW"]));
    expect(login.body.data.user.permissions).not.toEqual(expect.arrayContaining(["CUSTOMER_CREATE", "REPORT_EXPORT", "AUDIT_VIEW", "ADMIN_ACCESS"]));
  });

  afterAll(async () => {
    await closeDb();
  });

  describe("granular per-action permissions (deny-by-default) enforced on the API, independent of the frontend", () => {
    it("allows a view-only user to GET a permitted resource", async () => {
      const res = await request(getApp()).get(`${API}/customers`).set(authed(readOnlyToken));
      expect(res.status).toBe(200);
    });

    it("denies the same user a create on that same resource with 403, not a silent no-op", async () => {
      const res = await request(getApp())
        .post(`${API}/customers`)
        .set(authed(readOnlyToken))
        .send({ name: "Should be rejected", code: unique("RBACX"), email: "rejected@example.test" });
      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
    });

    it("denies REPORT_EXPORT to a user who has REPORT_VIEW but not REPORT_EXPORT specifically", async () => {
      const viewRes = await request(getApp()).get(`${API}/reports/ticket-summary`).set(authed(readOnlyToken));
      expect(viewRes.status).toBe(200);

      const exportRes = await request(getApp()).get(`${API}/reports/ticket-summary/export`).set(authed(readOnlyToken));
      expect(exportRes.status).toBe(403);
    });

    it("denies AUDIT_VIEW to a role that was never granted it, even though it's granted CUSTOMER_VIEW/REPORT_VIEW", async () => {
      const res = await request(getApp()).get(`${API}/audit-logs`).set(authed(readOnlyToken));
      expect(res.status).toBe(403);
    });

    it("denies ADMIN_ACCESS-gated routes (role/permission catalog) to a non-admin", async () => {
      const res = await request(getApp()).get(`${API}/roles/permissions`).set(authed(readOnlyToken));
      expect(res.status).toBe(403);
    });

    it("still allows the Super Administrator through every one of the above (positive control)", async () => {
      for (const req_ of [
        request(getApp()).get(`${API}/reports/ticket-summary/export`),
        request(getApp()).get(`${API}/audit-logs`),
        request(getApp()).get(`${API}/roles/permissions`),
      ]) {
        const res = await req_.set(authed(admin.accessToken));
        expect(res.status).toBe(200);
      }
    });
  });

  describe("authentication bypass attempts", () => {
    it("rejects a protected route with no Authorization header at all", async () => {
      const res = await request(getApp()).get(`${API}/customers`);
      expect(res.status).toBe(401);
    });

    it("rejects a syntactically-invalid bearer token", async () => {
      const res = await request(getApp()).get(`${API}/customers`).set({ Authorization: "Bearer not-a-real-jwt" });
      expect(res.status).toBe(401);
    });

    it("rejects a well-formed JWT signed with the wrong secret (forged token)", async () => {
      const forged = jwt.sign({ sub: admin.userId, roleId: "does-not-matter", tokenVersion: 0 }, "wrong-secret-attacker-controlled", {
        expiresIn: "15m",
      });
      const res = await request(getApp()).get(`${API}/customers`).set({ Authorization: `Bearer ${forged}` });
      expect(res.status).toBe(401);
    });

    it("rejects a token whose alg has been switched to 'none' (classic JWT bypass attempt)", async () => {
      const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
      const payload = Buffer.from(JSON.stringify({ sub: admin.userId, roleId: "x", tokenVersion: 0 })).toString("base64url");
      const noneToken = `${header}.${payload}.`;
      const res = await request(getApp()).get(`${API}/customers`).set({ Authorization: `Bearer ${noneToken}` });
      expect(res.status).toBe(401);
    });

    it("rejects an expired token", async () => {
      const expired = jwt.sign({ sub: admin.userId, roleId: "x", tokenVersion: 0 }, process.env.JWT_ACCESS_SECRET as string, {
        expiresIn: "-10s",
      });
      const res = await request(getApp()).get(`${API}/customers`).set({ Authorization: `Bearer ${expired}` });
      expect(res.status).toBe(401);
    });

    it("does not allow a customer-portal (tenant) access token onto a vendor-only route", async () => {
      // Two separate JWT signing/verification chains by design
      // (middleware/tenantAuth.middleware.ts vs middleware/auth.middleware.ts)
      // — this proves they don't cross-accept each other's tokens.
      const code = unique("S10RBAC");
      const customer = await request(getApp())
        .post(`${API}/customers`)
        .set(authed(admin.accessToken))
        .send({ name: `RBAC cross-domain ${code}`, code, email: `${code.toLowerCase()}@example.test` });
      await request(getApp())
        .post(`${API}/customers/${customer.body.data.id}/users`)
        .set(authed(admin.accessToken))
        .send({ firstName: "Cross", lastName: "Domain", email: "cross@example.test", role: "customer_admin", password: "TestPass123" });
      const tenant = await loginCustomer(code, "cross@example.test", "TestPass123");

      const res = await request(getApp()).get(`${API}/customers`).set(authed(tenant.accessToken));
      expect(res.status).toBe(401);

      await request(getApp()).patch(`${API}/customers/${customer.body.data.id}/status`).set(authed(admin.accessToken)).send({ status: "inactive" });
    });
  });

  describe("injection and data-handling security probes", () => {
    it("treats a SQL-injection-shaped search term as a literal string, not a syntax break or data leak", async () => {
      const res = await request(getApp()).get(`${API}/customers`).query({ search: "' OR '1'='1" }).set(authed(admin.accessToken));
      expect(res.status).toBe(200);
      // A real injection succeeding would return every customer row
      // regardless of the (nonsense) search term; the parameterized LIKE
      // query treats it as a literal string that (almost certainly)
      // matches nothing.
      expect(res.body.data.items.length).toBe(0);
    });

    it("does not error or leak a stack trace on a SQL-metacharacter-heavy search term", async () => {
      const res = await request(getApp())
        .get(`${API}/customers`)
        .query({ search: "'; DROP TABLE customers; --" })
        .set(authed(admin.accessToken));
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);

      // The table is still there and still queryable — the strongest
      // possible proof nothing was actually executed.
      const stillWorks = await request(getApp()).get(`${API}/customers`).set(authed(admin.accessToken));
      expect(stillWorks.status).toBe(200);
    });

    it("stores an XSS-shaped payload as inert text (no server-side HTML execution) and relies on the frontend's own escaping to render it safely", async () => {
      const code = unique("S10XSS");
      const customerRes = await request(getApp())
        .post(`${API}/customers`)
        .set(authed(admin.accessToken))
        .send({ name: '<script>alert(1)</script>', code, email: `${code.toLowerCase()}@example.test` });
      expect(customerRes.status).toBe(201);
      // The API's job is only to not choke on it or double-encode it
      // unpredictably — round-trips as exactly what was sent.
      expect(customerRes.body.data.name).toBe('<script>alert(1)</script>');

      const getRes = await request(getApp()).get(`${API}/customers/${customerRes.body.data.id}`).set(authed(admin.accessToken));
      expect(getRes.body.data.name).toBe('<script>alert(1)</script>');

      await request(getApp()).patch(`${API}/customers/${customerRes.body.data.id}/status`).set(authed(admin.accessToken)).send({ status: "inactive" });
    });

    it("never returns a password or password hash in any user-facing response", async () => {
      const me = await request(getApp()).get(`${API}/auth/me`).set(authed(admin.accessToken));
      const usersList = await request(getApp()).get(`${API}/users`).set(authed(admin.accessToken));
      const payload = JSON.stringify(me.body) + JSON.stringify(usersList.body);
      expect(payload.toLowerCase()).not.toMatch(/passwordhash|"password"/);
    });
  });

  describe("Sprint 28: Phase 2 (SLA/Escalation) permission-gating regression coverage", () => {
    // Sprint 27's own development-plan entry (§6) recorded this exact
    // 403/200/401 behavior as a *live, manual* check only ("confirmed the
    // router-mount-order design actually works... with the permission
    // revoked, GET /reports/sla/breach correctly returned 403, then
    // correctly returned 200 again once restored"). Sprint 28 promotes
    // that into the automated suite so a future regression is caught by
    // CI, not by the next sprint's own manual smoke test.
    let supportEngineerToken: string;
    let permissionProbeCustomerId: string;

    beforeAll(async () => {
      // A real, active customer so `resolveTenant` (which runs before any
      // route-level `requirePermission` on `/support/tickets/:customerId/...`,
      // per the auth -> tenant -> permission chain) doesn't itself 404 before
      // the permission gate this test is actually probing ever runs.
      const code = unique("S28RBAC");
      const customerRes = await request(getApp())
        .post(`${API}/customers`)
        .set(authed(admin.accessToken))
        .send({ name: `Sprint 28 RBAC probe ${code}`, code, email: `${code.toLowerCase()}@example.test` });
      expect(customerRes.status).toBe(201);
      permissionProbeCustomerId = customerRes.body.data.id;

      const roles = await request(getApp()).get(`${API}/roles`).set(authed(admin.accessToken));
      const engineerRole = roles.body.data.find((r: { name: string }) => r.name === "Support Engineer");
      expect(engineerRole).toBeTruthy();

      const email = `${unique("s28engineer")}@example.test`;
      const created = await request(getApp())
        .post(`${API}/users`)
        .set(authed(admin.accessToken))
        .send({ firstName: "Support", lastName: "Engineer", email, roleId: engineerRole.id, password: "TestPass123" });
      expect(created.status).toBe(201);

      const login = await request(getApp()).post(`${API}/auth/login`).send({ email, password: "TestPass123" });
      expect(login.status).toBe(200);
      supportEngineerToken = login.body.data.accessToken;
      // Per seedRolesAndPermissions.ts: Support Engineer gets ESCALATION_EXECUTE
      // but is deliberately withheld SLA_REPORT_VIEW (only Support Manager and
      // Read-Only User get it) — the assumption every "expect 403" below relies on.
      expect(login.body.data.user.permissions).toEqual(expect.arrayContaining(["ESCALATION_EXECUTE"]));
      expect(login.body.data.user.permissions).not.toEqual(expect.arrayContaining(["SLA_REPORT_VIEW"]));
    });

    it("denies SLA_REPORT_VIEW-gated routes to a role that lacks it (Support Engineer), even though it holds other Phase 2 permissions", async () => {
      const res = await request(getApp()).get(`${API}/reports/sla/compliance-by-customer`).set(authed(supportEngineerToken));
      expect(res.status).toBe(403);
    });

    it("allows a role holding SLA_REPORT_VIEW (Read-Only User) to view every SLA report", async () => {
      for (const key of ["compliance-by-customer", "compliance-by-priority", "breach", "escalation"]) {
        const res = await request(getApp()).get(`${API}/reports/sla/${key}`).set(authed(readOnlyToken));
        expect(res.status).toBe(200);
      }
    });

    it("denies CSV export on an SLA report to a user who has SLA_REPORT_VIEW but not REPORT_EXPORT (Read-Only User) — the two gates are independent", async () => {
      const res = await request(getApp()).get(`${API}/reports/sla/breach/export`).set(authed(readOnlyToken));
      expect(res.status).toBe(403);
    });

    it("rejects an unauthenticated request to an SLA report route with 401, same as every other protected route", async () => {
      const res = await request(getApp()).get(`${API}/reports/sla/compliance-by-customer`);
      expect(res.status).toBe(401);
    });

    it("still allows the Super Administrator through both SLA report view and export (positive control)", async () => {
      const viewRes = await request(getApp()).get(`${API}/reports/sla/breach`).set(authed(admin.accessToken));
      expect(viewRes.status).toBe(200);
      const exportRes = await request(getApp()).get(`${API}/reports/sla/breach/export`).set(authed(admin.accessToken));
      expect(exportRes.status).toBe(200);
    });

    it("denies ESCALATION_EXECUTE-gated manual escalation to a role that lacks it (Read-Only User)", async () => {
      // Any existing ticket id is fine for this — the permission middleware
      // runs before the controller ever loads the ticket, so a 403 here
      // proves the gate, independent of whether the ticket itself exists.
      const res = await request(getApp())
        .patch(`${API}/support/tickets/${permissionProbeCustomerId}/does-not-matter/escalate`)
        .set(authed(readOnlyToken))
        .send({ targetSupportGroupId: "does-not-matter" });
      expect(res.status).toBe(403);
    });
  });

  describe("rate limiting (brute-force protection, PRD §50)", () => {
    // Kept last and against an email that isn't used by any earlier test
    // in this file, so tripping the limiter here can't make an earlier
    // `beforeAll`/test's own login start failing with 429 on a shared
    // Jest worker (development plan's own "restart resets the in-memory
    // limiter" note from Sprint 9 doesn't apply inside one test process).
    it("returns 429 after exceeding LOGIN_RATE_LIMIT_MAX rapid login attempts against one endpoint", async () => {
      const email = `${unique("s10ratelimit")}@example.test`;
      const attempts = Number(process.env.LOGIN_RATE_LIMIT_MAX ?? 10) + 2;
      let sawTooManyRequests = false;
      for (let i = 0; i < attempts; i++) {
        const res = await request(getApp()).post(`${API}/auth/login`).send({ email, password: "wrong-password" });
        if (res.status === 429) {
          sawTooManyRequests = true;
          break;
        }
        expect(res.status).toBe(401);
      }
      expect(sawTooManyRequests).toBe(true);
    });
  });
});
