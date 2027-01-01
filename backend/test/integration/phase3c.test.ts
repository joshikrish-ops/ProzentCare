import request from "supertest";
import { API, AuthedVendor, authed, closeDb, getApp, initDb, loginCustomer, loginSuperAdmin, unique } from "./helpers";

describe("Phase 3C: rules, forms, priority matrix and monitoring", () => {
  let admin: AuthedVendor;
  let customerId: string;
  let token: string;
  let base: { applicationId: string; ticketTypeId: string; priorityId: string; severityId: string };
  let statuses: Array<{ id: string; code: string }>;
  let priorities: Array<{ id: string; code: string }>;
  const ruleIds: string[] = [];

  const api = () => request(getApp());
  const a = {
    get: (url: string, query: object = {}) => api().get(`${API}${url}`).query(query).set(authed(admin.accessToken)),
    post: (url: string, body: object = {}) => api().post(`${API}${url}`).set(authed(admin.accessToken)).send(body),
    put: (url: string, body: object) => api().put(`${API}${url}`).set(authed(admin.accessToken)).send(body),
    patch: (url: string, body: object) => api().patch(`${API}${url}`).set(authed(admin.accessToken)).send(body),
  };
  const list = async (url: string) => (await a.get(url, { pageSize: 100 })).body.data.items;
  const sid = (code: string) => statuses.find((s) => s.code === code)!.id;
  const pid = (code: string) => priorities.find((p) => p.code === code)!.id;
  const url = (ticketId: string, path = "") => `/support/tickets/${customerId}/${ticketId}${path}`;
  const read = async (ticketId: string) => (await a.get(url(ticketId))).body.data;

  function create(extra: Record<string, string> = {}, omit: string[] = []) {
    const req = api().post(`${API}/tickets`).set(authed(token));
    const fields: Record<string, string> = { ...base, summary: "Phase 3C probe", description: "Probe", ...extra };
    for (const [k, v] of Object.entries(fields)) if (!omit.includes(k)) req.field(k, v);
    return req;
  }

  async function rule(body: object) {
    const res = await a.post("/business-rules", { customerId, ...body });
    expect(res.status).toBe(201);
    ruleIds.push(res.body.data.id);
    await a.post(`/business-rules/${res.body.data.id}/activate`).expect(200);
    return res.body.data.id as string;
  }

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();
    statuses = await list("/config/statuses");
    priorities = await list("/config/priorities");
    let app = (await list("/applications"))[0];
    if (!app) app = (await a.post("/applications", { name: "P3C App", code: unique("P3CAPP") })).body.data;
    base = { applicationId: app.id, ticketTypeId: (await list("/config/ticket-types"))[0].id, priorityId: pid("P4"), severityId: (await list("/config/severities"))[0].id };
    const code = unique("P3C");
    customerId = (await a.post("/customers", { name: code, code, email: `${code.toLowerCase()}@example.test` })).body.data.id;
    await a.post(`/customers/${customerId}/users`, { firstName: "P3", lastName: "Admin", email: "p3c@example.test", role: "customer_admin", password: "TestPass123" });
    token = (await loginCustomer(code, "p3c@example.test", "TestPass123")).accessToken;
  });

  afterAll(async () => {
    for (const id of ruleIds) await a.post(`/business-rules/${id}/deactivate`);
    await a.patch(`/customers/${customerId}/status`, { status: "inactive" });
    await closeDb();
  });

  it("runs rules in order, once, without looping and without overwriting", async () => {
    await rule({
      name: "Raise",
      triggerEvent: "TICKET_CREATED",
      priorityOrder: 1,
      conditions: { field: "summary", operator: "contains", value: "probe" },
      actions: [{ type: "set_priority", priorityId: pid("P1") }, { type: "internal_note", text: "Raised by rule" }],
    });
    await rule({ name: "Lower", triggerEvent: "TICKET_CREATED", priorityOrder: 2, actions: [{ type: "set_priority", priorityId: pid("P3") }] });
    // Reacts to the change its own action makes: must stop rather than loop.
    await rule({ name: "Echo", triggerEvent: "PRIORITY_CHANGED", actions: [{ type: "set_priority", priorityId: pid("P2") }] });

    const res = await create();
    expect(res.status).toBe(201);
    const ticket = await read(res.body.data.id);
    expect(ticket.priorityId).toBe(pid("P2"));
    expect(ticket.comments.filter((c: { isInternal: boolean }) => c.isInternal)).toHaveLength(1);

    const log = (await a.get("/workflow-executions", { customerId })).body.data as Array<{ ruleName: string; result: string; ticketId: string; actions: Array<{ status: string }> }>;
    const mine = log.filter((l) => l.ticketId === ticket.id);
    expect(mine.find((l) => l.ruleName === "Lower")!.actions[0].status).toBe("SKIPPED_CONFLICT");
    expect(mine.filter((l) => l.ruleName === "Echo").map((l) => l.result).sort()).toEqual(["SKIPPED", "SUCCESS"]);
    for (const id of ruleIds) await a.post(`/business-rules/${id}/deactivate`).expect(200);
  });

  it("logs a failed action and offers a retry", async () => {
    const id = await rule({ name: "Broken", triggerEvent: "TICKET_CREATED", actions: [{ type: "request_approval", statusId: sid("CLOSED") }] });
    const ticket = (await create()).body.data;
    const failed = (await a.get("/workflow-executions", { customerId, result: "FAILED" })).body.data.find((l: { ticketId: string }) => l.ticketId === ticket.id);
    expect(failed.retryStatus).toBe("WILL_RETRY");
    const again = await a.post(`/workflow-executions/${failed.id}/retry`, { customerId });
    expect(again.body.data.find((l: { id: string }) => l.id === failed.id).attempts).toBe(2);
    await a.post(`/business-rules/${id}/deactivate`).expect(200);
  });

  it("validates custom fields on the server", async () => {
    const code = unique("env").toLowerCase().replace(/[^a-z0-9_]/g, "_");
    const extra = `${code}_n`;
    expect((await a.post("/custom-fields", { code, label: "Region", fieldType: "select", options: ["APAC", "EU"] })).status).toBe(201);
    expect((await a.post("/custom-fields", { code: extra, label: "Site", fieldType: "text" })).status).toBe(201);
    const form = await a.post("/ticket-forms", {
      name: "Create form",
      code: unique("F"),
      context: "CREATE",
      customerId,
      definition: { sections: [{ title: "Extra", fields: [{ fieldCode: code, required: true }, { fieldCode: extra, visibleWhen: { field: `custom.${code}`, operator: "equals", value: "EU" }, required: true }] }] },
    });
    expect(form.status).toBe(201);
    await a.post(`/ticket-forms/${form.body.data.id}/publish`).expect(200);

    expect((await create()).body.error.code).toBe("REQUIRED_FIELD_MISSING");
    expect((await create({ customFields: JSON.stringify({ [code]: "Mars" }) })).body.error.code).toBe("INVALID_FIELD_VALUE");
    expect((await create({ customFields: JSON.stringify({ [code]: "EU" }) })).body.error.code).toBe("REQUIRED_FIELD_MISSING");
    expect((await create({ customFields: JSON.stringify({ [code]: "APAC", nope: 1 }) })).body.error.code).toBe("UNKNOWN_FIELD");
    // The hidden field is ignored whatever the client sends.
    const ok = await create({ customFields: JSON.stringify({ [code]: "APAC", [extra]: "hidden" }) });
    expect(ok.status).toBe(201);
    expect(ok.body.data.customFields.map((f: { code: string }) => f.code)).toEqual([code]);
    await a.put(`/ticket-forms/${form.body.data.id}`, { name: "Create form", code: form.body.data.code, context: "CREATE", customerId, status: "inactive" }).expect(200);
    // Old values stay readable after the form is retired.
    expect((await read(ok.body.data.id)).customFields[0].value).toBe("APAC");
  });

  it("sets priority from the matrix and records overrides", async () => {
    const mapping = (await a.get("/priority-matrix")).body.data.defaults;
    await a.put("/priority-matrix", { customerId, enabled: true, mapping }).expect(200);
    expect((await create({}, ["priorityId"])).body.error.code).toBe("IMPACT_URGENCY_REQUIRED");
    const res = await create({ impact: "HIGH", urgency: "HIGH" });
    expect(res.body.data.priorityId).toBe(pid("P1"));
    const id = res.body.data.id;
    expect((await a.patch(url(id, "/priority"), { priorityId: pid("P3") })).body.error.code).toBe("OVERRIDE_REASON_REQUIRED");
    expect((await a.patch(url(id, "/priority"), { priorityId: pid("P3"), reason: "Agreed with customer" })).body.data.priorityOverrideReason).toBe("Agreed with customer");
    expect((await a.put(url(id), { urgency: "LOW" })).body.data.priorityId).toBe(pid("P3"));
    expect((await a.put(url(id), { impact: "LOW" })).body.data.priorityId).toBe(pid("P4"));
    await a.put("/priority-matrix", { customerId, enabled: false, mapping }).expect(200);
  });

  it("reports dashboard figures", async () => {
    const dashboard = (await a.get("/dashboard/workflow", { customerId })).body.data;
    expect(dashboard.activeInstances).toBeGreaterThan(0);
    expect(dashboard.failedExecutions).toBeGreaterThan(0);
    expect((await a.get("/reports/workflow", { customerId })).status).toBe(200);
    expect((await api().get(`${API}/dashboard/workflow`)).status).toBe(401);
  });
});
