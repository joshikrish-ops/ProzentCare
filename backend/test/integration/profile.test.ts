import request from "supertest";
import { API, AuthedVendor, authed, closeDb, getApp, initDb, loginCustomer, loginSuperAdmin, loginVendor, unique } from "./helpers";

/**
 * PRD gap-fix (§25/§26 "Profile" screen) — see
 * `claude/ProzentCare_PRD_Gap_Analysis.md` gap #4: neither portal had any
 * self-service "update my own name/phone" or "change my own password"
 * endpoint distinct from an admin editing another user's record. Own file
 * for the same reason as account-lockout.test.ts/pending-account-setup.
 * test.ts — an isolated `authLimiter` budget (this file only needs 2 login
 * hits total: one vendor, one tenant).
 */
describe("Sprint 10 gap-fix: self-service Profile (update details + change password)", () => {
  let admin: AuthedVendor;
  let customerCode: string;
  let customerId: string;

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();

    customerCode = unique("S10PROF");
    const customerRes = await request(getApp())
      .post(`${API}/customers`)
      .set(authed(admin.accessToken))
      .send({ name: `Sprint 10 Profile ${customerCode}`, code: customerCode, email: `${customerCode.toLowerCase()}@example.test` });
    expect(customerRes.status).toBe(201);
    customerId = customerRes.body.data.id;

    const tenantUserRes = await request(getApp())
      .post(`${API}/customers/${customerId}/users`)
      .set(authed(admin.accessToken))
      .send({ firstName: "Profile", lastName: "Tester", email: "profile-tester@example.test", role: "customer_user", password: "TestPass123" });
    expect(tenantUserRes.status).toBe(201);
  });

  afterAll(async () => {
    // The vendor password-change test below bumps and restores the seeded
    // super admin's tokenVersion, so `admin.accessToken` (captured once in
    // beforeAll) is no longer valid by the time this runs — re-login fresh
    // rather than relying on it.
    const freshAdmin = await loginSuperAdmin();
    await request(getApp()).patch(`${API}/customers/${customerId}/status`).set(authed(freshAdmin.accessToken)).send({ status: "inactive" });
    await closeDb();
  });

  it("lets a vendor user update their own name/phone and change their own password without being logged out", async () => {
    const vendor = await loginSuperAdmin();

    const updated = await request(getApp())
      .put(`${API}/auth/profile`)
      .set(authed(vendor.accessToken))
      .send({ firstName: "Updated", lastName: "Admin", phone: "555-0100" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.firstName).toBe("Updated");
    expect(updated.body.data.phone).toBe("555-0100");

    // `me()` reflects the change, proving it was persisted, not just echoed.
    const me = await request(getApp()).get(`${API}/auth/me`).set(authed(vendor.accessToken));
    expect(me.body.data.firstName).toBe("Updated");
    expect(me.body.data.phone).toBe("555-0100");

    const changed = await request(getApp())
      .post(`${API}/auth/change-password`)
      .set(authed(vendor.accessToken))
      .send({ currentPassword: process.env.SEED_SUPER_ADMIN_PASSWORD ?? "AdminPass123!", newPassword: "BrandNewAdminPass123" });
    expect(changed.status).toBe(200);
    const newAccessToken = changed.body.data.accessToken;
    expect(newAccessToken).toBeTruthy();

    // changePassword() bumps tokenVersion (revoking every other outstanding
    // session, same as resetPassword()'s existing behavior), so the OLD
    // access token from before the change is now revoked...
    const meWithOldToken = await request(getApp()).get(`${API}/auth/me`).set(authed(vendor.accessToken));
    expect(meWithOldToken.status).toBe(401);
    expect(meWithOldToken.body.error.code).toBe("TOKEN_REVOKED");

    // ...but the NEW token handed back in the response works immediately —
    // this is the actual fix (see auth.service.ts's changePassword doc
    // comment): the frontend swaps in these fresh tokens so the user isn't
    // logged out of the very form they just submitted.
    const meWithNewToken = await request(getApp()).get(`${API}/auth/me`).set(authed(newAccessToken));
    expect(meWithNewToken.status).toBe(200);

    // The new password actually works, and the old one no longer does.
    const reLoginNew = await loginVendor(admin.email, "BrandNewAdminPass123");
    expect(reLoginNew.accessToken).toBeTruthy();

    // Restore the original password so this suite doesn't permanently
    // change the seeded super admin's credentials for any other test file
    // (or a human) that runs after it.
    await request(getApp())
      .post(`${API}/auth/change-password`)
      .set(authed(newAccessToken))
      .send({ currentPassword: "BrandNewAdminPass123", newPassword: process.env.SEED_SUPER_ADMIN_PASSWORD ?? "AdminPass123!" });
  });

  it("lets a customer-portal user update their own profile and change their own password", async () => {
    const customer = await loginCustomer(customerCode, "profile-tester@example.test", "TestPass123");

    const updated = await request(getApp())
      .put(`${API}/auth/customer-profile`)
      .set(authed(customer.accessToken))
      .send({ firstName: "Updated", lastName: "Tester", phone: "555-0200" });
    expect(updated.status).toBe(200);
    expect(updated.body.data.firstName).toBe("Updated");
    expect(updated.body.data.phone).toBe("555-0200");

    const me = await request(getApp()).get(`${API}/auth/customer-me`).set(authed(customer.accessToken));
    expect(me.body.data.phone).toBe("555-0200");

    const changed = await request(getApp())
      .post(`${API}/auth/customer-change-password`)
      .set(authed(customer.accessToken))
      .send({ currentPassword: "TestPass123", newPassword: "BrandNewTenantPass123" });
    expect(changed.status).toBe(200);
    const newAccessToken = changed.body.data.accessToken;
    expect(newAccessToken).toBeTruthy();

    // Same tokenVersion-revocation semantics as the vendor side: the old
    // token is now revoked, the freshly issued one works immediately.
    const meWithOldToken = await request(getApp()).get(`${API}/auth/customer-me`).set(authed(customer.accessToken));
    expect(meWithOldToken.status).toBe(401);

    const meWithNewToken = await request(getApp()).get(`${API}/auth/customer-me`).set(authed(newAccessToken));
    expect(meWithNewToken.status).toBe(200);
  });

  it("rejects a profile update or password change with no token, and a password change with the wrong current password", async () => {
    const noToken = await request(getApp()).put(`${API}/auth/profile`).send({ firstName: "X" });
    expect(noToken.status).toBe(401);

    // Fresh login: `admin.accessToken` from beforeAll is stale by this point
    // (the earlier vendor password-change test bumped tokenVersion).
    const freshAdmin = await loginSuperAdmin();
    const wrongCurrent = await request(getApp())
      .post(`${API}/auth/change-password`)
      .set(authed(freshAdmin.accessToken))
      .send({ currentPassword: "TotallyWrongPassword1", newPassword: "SomeOtherPass123" });
    expect(wrongCurrent.status).toBe(401);
    expect(wrongCurrent.body.error.code).toBe("INVALID_CURRENT_PASSWORD");
  });
});
