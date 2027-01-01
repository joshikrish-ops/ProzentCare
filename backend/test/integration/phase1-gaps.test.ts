import request from "supertest";
import { API, AuthedVendor, authed, closeDb, getApp, initDb, loginCustomer, loginSuperAdmin, unique } from "./helpers";
import { AppDataSource } from "../../src/database/data-source";
import { EmailDelivery } from "../../src/entities/master/EmailDelivery";
import { emailService } from "../../src/modules/notifications/email.service";
import { emailDeliveryService } from "../../src/modules/notifications/emailDelivery.service";
import { env } from "../../src/config/env";

describe("Phase 1 gap fixes", () => {
  let admin: AuthedVendor;
  let customerId: string;
  let token: string;
  let base: { applicationId: string; ticketTypeId: string; priorityId: string; severityId: string };
  let categoryId: string;
  let statuses: { id: string; code: string }[];

  const statusId = (code: string) => statuses.find((s) => s.code === code)!.id;
  const list = async (url: string) => (await request(getApp()).get(`${API}${url}`).query({ pageSize: 100 }).set(authed(admin.accessToken))).body.data.items;

  async function createTicket(extra: Record<string, string> = {}) {
    const req = request(getApp()).post(`${API}/tickets`).set(authed(token));
    for (const [k, v] of Object.entries({ ...base, summary: "Gap probe", description: "Probe", ...extra })) req.field(k, v);
    return req;
  }
  const move = (ticketId: string, code: string, extra: object = {}) =>
    request(getApp())
      .patch(`${API}/support/tickets/${customerId}/${ticketId}/status`)
      .set(authed(admin.accessToken))
      .send({ statusId: statusId(code), ...extra });

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();
    statuses = await list("/config/statuses");
    let app = (await list("/applications"))[0];
    if (!app) {
      app = (await request(getApp()).post(`${API}/applications`).set(authed(admin.accessToken)).send({ name: "Gap App", code: unique("GAPAPP") })).body.data;
    }
    base = {
      applicationId: app.id,
      ticketTypeId: (await list("/config/ticket-types"))[0].id,
      priorityId: (await list("/config/priorities"))[0].id,
      severityId: (await list("/config/severities"))[0].id,
    };
    const category = await request(getApp()).post(`${API}/config/categories`).set(authed(admin.accessToken)).send({ name: unique("GapCat") });
    categoryId = category.body.data.id;

    const code = unique("GAPIT");
    const customer = await request(getApp())
      .post(`${API}/customers`)
      .set(authed(admin.accessToken))
      .send({ name: code, code, email: `${code.toLowerCase()}@example.test` });
    customerId = customer.body.data.id;
    await request(getApp())
      .post(`${API}/customers/${customerId}/users`)
      .set(authed(admin.accessToken))
      .send({ firstName: "Gap", lastName: "Admin", email: "gap@example.test", role: "customer_admin", password: "TestPass123" });
    token = (await loginCustomer(code, "gap@example.test", "TestPass123")).accessToken;
  });

  afterAll(async () => {
    await request(getApp()).patch(`${API}/customers/${customerId}/status`).set(authed(admin.accessToken)).send({ status: "inactive" });
    await closeDb();
  });

  it("stores the extra technical and business fields, and rejects a bad date", async () => {
    const extra = {
      apiReference: "POST /orders", databaseReference: "orders.id=7", errorMessage: "ORA-1", logReference: "log-9",
      businessProcess: "Billing", desiredResolutionDate: "2027-02-15",
    };
    const res = await createTicket({ ...extra, categoryId });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject(extra);

    const edit = await request(getApp())
      .put(`${API}/support/tickets/${customerId}/${res.body.data.id}`)
      .set(authed(admin.accessToken))
      .send({ businessProcess: "Payroll", desiredResolutionDate: null });
    expect(edit.body.data).toMatchObject({ businessProcess: "Payroll", desiredResolutionDate: null });

    expect((await createTicket({ desiredResolutionDate: "2027-02-30" })).status).toBe(400);
  });

  it("filters the queue by category and sorts by a chosen column", async () => {
    const filtered = await request(getApp()).get(`${API}/support/tickets`).query({ categoryId }).set(authed(admin.accessToken));
    expect(filtered.body.data.items).toHaveLength(1);
    const sorted = await request(getApp())
      .get(`${API}/support/tickets`)
      .query({ customerId, sortBy: "ticketNumber", sortDir: "ASC" })
      .set(authed(admin.accessToken));
    const numbers = sorted.body.data.items.map((t: { ticketNumber: string }) => t.ticketNumber);
    expect(numbers).toEqual([...numbers].sort());
  });

  it("needs a closure reason to reject, then allows reopen only with a reason", async () => {
    const id = (await createTicket()).body.data.id;
    expect((await move(id, "REJECTED")).body.error.code).toBe("CLOSURE_REASON_REQUIRED");
    const rejected = await move(id, "REJECTED", { closureReason: "Not a defect" });
    expect(rejected.body.data.closureReason).toBe("Not a defect");
    expect((await move(id, "REOPENED")).body.error.code).toBe("REOPEN_REASON_REQUIRED");
    const reopened = await move(id, "REOPENED", { reopenReason: "It is a defect" });
    expect(reopened.body.data).toMatchObject({ statusCode: "REOPENED", reopenReason: "It is a defect", closureReason: null });
    expect(reopened.body.data.allowedStatusIds).toEqual(expect.arrayContaining([statusId("ASSIGNED"), statusId("IN_PROGRESS")]));
    expect(reopened.body.data.allowedStatusIds).not.toContain(statusId("CLOSED"));
  });

  it("records the customer's confirmation when they close a resolved ticket", async () => {
    const id = (await createTicket()).body.data.id;
    for (const code of ["OPEN", "ASSIGNED", "IN_PROGRESS"]) expect((await move(id, code)).status).toBe(200);
    expect((await move(id, "RESOLVED", { resolutionSummary: "Done" })).status).toBe(200);
    const closed = await request(getApp()).post(`${API}/tickets/${id}/close`).set(authed(token));
    expect(closed.body.data).toMatchObject({ customerVerification: "CONFIRMED", closureReason: "Resolution confirmed by customer", closedByName: "Gap Admin" });
  });

  it("rejects a file whose content does not match its extension", async () => {
    const req = await createTicket();
    const upload = (name: string, data: Buffer) =>
      request(getApp()).post(`${API}/tickets/${req.body.data.id}/attachments`).set(authed(token)).attach("attachments", data, name);
    expect((await upload("shot.png", Buffer.from("not a picture"))).body.error.code).toBe("ATTACHMENT_CONTENT_MISMATCH");
    expect((await upload("notes.txt", Buffer.from([0x4d, 0x5a, 0x90, 0x00, 1]))).body.error).toMatchObject({ category: "FILE_ERROR" });
    const ok = await upload("shot.png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]));
    expect(ok.status).toBe(201);
    expect(ok.body.data.attachments[0].mimeType).toBe("image/png");
  });

  it("returns a correlation id", async () => {
    expect((await request(getApp()).get("/health").set("X-Request-Id", "caller-id-12345")).headers["x-request-id"]).toBe("caller-id-12345");
    expect((await request(getApp()).get("/health").set("X-Request-Id", "bad id!")).headers["x-request-id"]).not.toBe("bad id!");
  });

  it("tracks email status, retries a failed send, and suppresses duplicates", async () => {
    const repo = AppDataSource.getRepository(EmailDelivery);
    const settle = () => new Promise((r) => setTimeout(r, 300));
    jest.spyOn(emailService, "isConfigured").mockReturnValue(true);
    const transmit = jest.spyOn(emailService, "transmit").mockRejectedValueOnce(new Error("smtp down")).mockResolvedValue();
    const mail = { channel: "vendor" as const, to: `${unique("m")}@example.test`, subject: "Hi", html: "<p>x</p>", text: "x" };

    await emailDeliveryService.enqueue(mail);
    await emailDeliveryService.enqueue(mail);
    await settle();
    let rows = await repo.find({ where: { recipient: mail.to } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: "PENDING", attempts: 1, lastError: "smtp down" });

    await emailDeliveryService.retryDue(new Date(Date.now() + env.EMAIL_RETRY_BASE_SECONDS * 2000));
    rows = await repo.find({ where: { recipient: mail.to } });
    expect(rows[0]).toMatchObject({ status: "SENT", attempts: 2, bodyHtml: null });
    expect(transmit).toHaveBeenCalledTimes(2);

    // Account mail carries tokens: never stored, so a failure is final.
    transmit.mockRejectedValueOnce(new Error("smtp down"));
    await emailDeliveryService.enqueue({ ...mail, subject: "Reset", sensitive: true });
    await settle();
    const reset = await repo.findOne({ where: { recipient: mail.to, subject: "Reset" } });
    expect(reset).toMatchObject({ status: "FAILED", bodyHtml: null, bodyText: null });
    jest.restoreAllMocks();
  });
});
