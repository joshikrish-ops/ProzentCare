import request from "supertest";
import { API, AuthedVendor, authed, closeDb, getApp, initDb, loginSuperAdmin, unique } from "./helpers";

/**
 * PRD gap-fix (§7 "Account lock after repeated failures") — see
 * `claude/ProzentCare_PRD_Gap_Analysis.md` gap #3. Kept in its own file,
 * not folded into rbac-security.test.ts's existing "rate limiting"
 * describe, because every request this file makes against `/auth/login`
 * shares that file's own `authLimiter` budget (`LOGIN_RATE_LIMIT_MAX`,
 * default 10) — Jest gives each test FILE its own fresh module registry,
 * so a new file is the simplest way to get a clean rate-limit budget
 * rather than carefully rationing requests alongside that file's own
 * already-tight accounting.
 */
describe("Sprint 10 gap-fix: per-account lockout after repeated failed logins", () => {
  let admin: AuthedVendor;

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("locks a vendor user's account after FAILED_LOGIN_LOCK_THRESHOLD consecutive wrong passwords, and an admin unlock clears it", async () => {
    const threshold = Number(process.env.FAILED_LOGIN_LOCK_THRESHOLD ?? 5);

    const roles = await request(getApp()).get(`${API}/roles`).set(authed(admin.accessToken));
    const role = roles.body.data[0];
    expect(role).toBeTruthy();

    const email = `${unique("s10lockout")}@example.test`;
    const created = await request(getApp())
      .post(`${API}/users`)
      .set(authed(admin.accessToken))
      .send({ firstName: "Lockout", lastName: "Target", email, roleId: role.id, password: "TestPass123" });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe("active");
    const userId = created.body.data.id;

    // Every attempt before the threshold is a plain "invalid credentials" —
    // indistinguishable from a wrong password on a never-locked account,
    // by design (PRD §50 no account enumeration via the failure message
    // itself). Only once the threshold is crossed does the account (and
    // the error code) actually change.
    for (let attempt = 1; attempt <= threshold; attempt++) {
      const res = await request(getApp()).post(`${API}/auth/login`).send({ email, password: "wrong-password" });
      if (attempt < threshold) {
        expect(res.status).toBe(401);
        expect(res.body.error.code).toBe("INVALID_CREDENTIALS");
      } else {
        expect(res.status).toBe(403);
        expect(res.body.error.code).toBe("USER_LOCKED");
      }
    }

    const lockedDetail = await request(getApp()).get(`${API}/users/${userId}`).set(authed(admin.accessToken));
    expect(lockedDetail.status).toBe(200);
    expect(lockedDetail.body.data.status).toBe("locked");
    expect(lockedDetail.body.data.lockedAt).toBeTruthy();

    // An admin unlocking the account (PATCH .../status) also resets the
    // failed-attempt counter — see users.service.ts's `updateStatus` — not
    // just the visible status flag, otherwise a single further mistyped
    // password would immediately re-lock it.
    const unlock = await request(getApp()).patch(`${API}/users/${userId}/status`).set(authed(admin.accessToken)).send({ status: "active" });
    expect(unlock.status).toBe(200);
    expect(unlock.body.data.status).toBe("active");
    expect(unlock.body.data.lockedAt).toBeNull();

    const unlockedDetail = await request(getApp()).get(`${API}/users/${userId}`).set(authed(admin.accessToken));
    expect(unlockedDetail.body.data.status).toBe("active");
    expect(unlockedDetail.body.data.lockedAt).toBeNull();
  });
});
