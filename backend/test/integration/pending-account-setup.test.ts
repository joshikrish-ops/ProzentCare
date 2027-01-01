import request from "supertest";
import { API, AuthedVendor, authed, closeDb, getApp, initDb, loginSuperAdmin, unique } from "./helpers";

/**
 * PRD gap-fix (§9's 4-status list: Active/Inactive/Locked/Pending) — see
 * `claude/ProzentCare_PRD_Gap_Analysis.md` gap #3. In its own file for the
 * same reason as account-lockout.test.ts: a clean, independent
 * `authLimiter` budget rather than sharing one with another file's tests.
 *
 * Deliberately reuses the public `/auth/forgot-password` +
 * `/auth/reset-password` endpoints to drive "pending" -> "active", rather
 * than exercising `users.service.ts`'s `issueAccountSetupInvite` some
 * other way: `resetPassword()` doesn't care which flow generated the
 * token, so this is genuine end-to-end proof the two flows interoperate,
 * using only already-public API surface (no test-only backdoor needed).
 */
describe("Sprint 10 gap-fix: passwordless user invites and the 'pending' status", () => {
  let admin: AuthedVendor;

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("creates a passwordless user as 'pending', blocks login until setup, then activates via the emailed reset link", async () => {
    const roles = await request(getApp()).get(`${API}/roles`).set(authed(admin.accessToken));
    const role = roles.body.data[0];
    expect(role).toBeTruthy();

    const email = `${unique("s10pending")}@example.test`;
    const created = await request(getApp())
      .post(`${API}/users`)
      .set(authed(admin.accessToken))
      .send({ firstName: "Pending", lastName: "Invitee", email, roleId: role.id });
    expect(created.status).toBe(201);
    expect(created.body.data.status).toBe("pending");
    const userId = created.body.data.id;

    const blockedLogin = await request(getApp()).post(`${API}/auth/login`).send({ email, password: "anything-at-all" });
    expect(blockedLogin.status).toBe(403);
    expect(blockedLogin.body.error.code).toBe("USER_PENDING");

    // Re-sending the invite is only valid while still "pending".
    const resend = await request(getApp()).post(`${API}/users/${userId}/resend-invite`).set(authed(admin.accessToken));
    expect(resend.status).toBe(200);

    const forgot = await request(getApp()).post(`${API}/auth/forgot-password`).send({ email });
    expect(forgot.status).toBe(200);
    const token = forgot.body.data.resetToken;
    expect(token).toBeTruthy();

    const reset = await request(getApp()).post(`${API}/auth/reset-password`).send({ token, newPassword: "BrandNewPass123" });
    expect(reset.status).toBe(200);

    const afterActivation = await request(getApp()).get(`${API}/users/${userId}`).set(authed(admin.accessToken));
    expect(afterActivation.body.data.status).toBe("active");

    // Once active, re-inviting no longer makes sense.
    const resendAfterActive = await request(getApp()).post(`${API}/users/${userId}/resend-invite`).set(authed(admin.accessToken));
    expect(resendAfterActive.status).toBe(400);
    expect(resendAfterActive.body.error.code).toBe("USER_NOT_PENDING");
  });
});
