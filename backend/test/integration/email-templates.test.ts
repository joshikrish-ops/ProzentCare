import request from "supertest";
import { API, AuthedVendor, authed, closeDb, getApp, initDb, loginSuperAdmin } from "./helpers";

/**
 * PRD gap-fix (§31/§36 "Configurable templates") — see
 * `claude/ProzentCare_PRD_Gap_Analysis.md` gap #5. No login-endpoint hits
 * here beyond `loginSuperAdmin()` in `beforeAll`, so no `authLimiter`
 * budget concern — this doesn't need its own dedicated file for that
 * reason, but it's kept separate anyway since it exercises an unrelated
 * module.
 */
describe("Sprint 10 gap-fix: DB-configurable email templates", () => {
  let admin: AuthedVendor;

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();
  });

  afterAll(async () => {
    // Leave the table exactly as this suite found it.
    await request(getApp()).post(`${API}/email-templates/TICKET_CREATED/reset`).set(authed(admin.accessToken));
    await closeDb();
  });

  it("lists every notification event's template, none customized on a fresh table", async () => {
    const res = await request(getApp()).get(`${API}/email-templates`).set(authed(admin.accessToken));
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data.length).toBeGreaterThanOrEqual(11); // 9 ticket-lifecycle events + PASSWORD_RESET + ACCOUNT_SETUP

    const ticketCreated = res.body.data.find((t: { event: string }) => t.event === "TICKET_CREATED");
    expect(ticketCreated).toBeTruthy();
    expect(ticketCreated.label).toBe("Ticket Created");
    expect(ticketCreated.subject).toContain("{{ticketNumber}}");
    expect(ticketCreated.availableVariables).toEqual(expect.arrayContaining(["ticketNumber", "recipientName"]));
  });

  it("rejects an unknown event name", async () => {
    const res = await request(getApp()).get(`${API}/email-templates/NOT_A_REAL_EVENT`).set(authed(admin.accessToken));
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("INVALID_EMAIL_TEMPLATE_EVENT");
  });

  it("lets an admin customize a template's wording, then revert it to the default", async () => {
    const before = await request(getApp()).get(`${API}/email-templates/TICKET_CREATED`).set(authed(admin.accessToken));
    expect(before.status).toBe(200);
    expect(before.body.data.isCustomized).toBe(false);
    const defaultSubject = before.body.data.subject;

    const updated = await request(getApp())
      .put(`${API}/email-templates/TICKET_CREATED`)
      .set(authed(admin.accessToken))
      .send({
        subject: "Custom subject for {{ticketNumber}}",
        bodyHtml: "<p>Custom body for {{ticketNumber}}</p>",
        bodyText: "Custom body for {{ticketNumber}}",
      });
    expect(updated.status).toBe(200);
    expect(updated.body.data.isCustomized).toBe(true);
    expect(updated.body.data.subject).toBe("Custom subject for {{ticketNumber}}");
    expect(updated.body.data.updatedByName).toBeTruthy();

    // The customization is visible from the list endpoint too, not just the single-event GET.
    const list = await request(getApp()).get(`${API}/email-templates`).set(authed(admin.accessToken));
    const fromList = list.body.data.find((t: { event: string }) => t.event === "TICKET_CREATED");
    expect(fromList.isCustomized).toBe(true);
    expect(fromList.subject).toBe("Custom subject for {{ticketNumber}}");

    const reset = await request(getApp()).post(`${API}/email-templates/TICKET_CREATED/reset`).set(authed(admin.accessToken));
    expect(reset.status).toBe(200);
    expect(reset.body.data.isCustomized).toBe(false);
    expect(reset.body.data.subject).toBe(defaultSubject);
  });

  it("rejects an empty subject/body", async () => {
    const res = await request(getApp())
      .put(`${API}/email-templates/TICKET_CREATED`)
      .set(authed(admin.accessToken))
      .send({ subject: "", bodyHtml: "<p>x</p>", bodyText: "x" });
    expect(res.status).toBe(400);
  });

  it("requires authentication", async () => {
    const res = await request(getApp()).get(`${API}/email-templates`);
    expect(res.status).toBe(401);
  });
});
