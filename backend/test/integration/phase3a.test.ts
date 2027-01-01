import request from "supertest";
import { API, AuthedVendor, authed, closeDb, getApp, initDb, loginCustomer, loginSuperAdmin, unique } from "./helpers";
import { AppDataSource } from "../../src/database/data-source";
import { Customer } from "../../src/entities/master/Customer";
import { DueWork } from "../../src/entities/tenant/DueWork";
import { OutboxEvent } from "../../src/entities/tenant/OutboxEvent";
import { SlaInstance } from "../../src/entities/tenant/SlaInstance";
import { SlaPause } from "../../src/entities/tenant/SlaPause";
import { WorkflowInstance } from "../../src/entities/tenant/WorkflowInstance";
import { tenantConnectionManager } from "../../src/database/tenant-connection-manager";
import { runWorkflowWorkerTick } from "../../src/modules/workflow/worker";
import { IsNull } from "typeorm";

describe("Phase 3A: workflow engine", () => {
  let admin: AuthedVendor;
  let customerId: string;
  let token: string;
  let base: { applicationId: string; ticketTypeId: string; priorityId: string; severityId: string };
  let statuses: Array<{ id: string; code: string }>;

  const api = () => request(getApp());
  const get = (url: string, query: object = {}) => api().get(`${API}${url}`).query(query).set(authed(admin.accessToken));
  const post = (url: string, body: object = {}) => api().post(`${API}${url}`).set(authed(admin.accessToken)).send(body);
  const put = (url: string, body: object) => api().put(`${API}${url}`).set(authed(admin.accessToken)).send(body);
  const patch = (url: string, body: object) => api().patch(`${API}${url}`).set(authed(admin.accessToken)).send(body);
  const list = async (url: string) => (await get(url, { pageSize: 100 })).body.data.items;
  const sid = (code: string) => statuses.find((s) => s.code === code)!.id;
  const url = (ticketId: string, path = "") => `/support/tickets/${customerId}/${ticketId}${path}`;
  const read = async (ticketId: string) => (await get(url(ticketId))).body.data;
  const move = (ticketId: string, code: string, extra: object = {}) => patch(url(ticketId, "/status"), { statusId: sid(code), ...extra });
  const portal = (path: string, body: object = {}) => api().post(`${API}/tickets${path}`).set(authed(token)).send(body);

  async function createTicket() {
    const req = api().post(`${API}/tickets`).set(authed(token));
    for (const [k, v] of Object.entries({ ...base, summary: "Phase 3 probe", description: "Probe" })) req.field(k, v);
    const res = await req;
    expect(res.status).toBe(201);
    return res.body.data;
  }

  async function tenant() {
    const customer = await AppDataSource.getRepository(Customer).findOneByOrFail({ id: customerId });
    return tenantConnectionManager.getConnection(customer);
  }

  async function inProgressTicket() {
    const ticket = await createTicket();
    expect((await patch(url(ticket.id, "/assign"), { assigneeId: admin.userId })).status).toBe(200);
    expect((await move(ticket.id, "IN_PROGRESS")).status).toBe(200);
    return ticket.id as string;
  }

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();
    statuses = await list("/config/statuses");
    let app = (await list("/applications"))[0];
    if (!app) app = (await post("/applications", { name: "P3 App", code: unique("P3APP") })).body.data;
    base = {
      applicationId: app.id,
      ticketTypeId: (await list("/config/ticket-types"))[0].id,
      priorityId: (await list("/config/priorities")).find((p: { code: string }) => p.code === "P1").id,
      severityId: (await list("/config/severities"))[0].id,
    };
    const code = unique("P3IT");
    customerId = (await post("/customers", { name: code, code, email: `${code.toLowerCase()}@example.test` })).body.data.id;
    await post(`/customers/${customerId}/users`, { firstName: "P3", lastName: "Admin", email: "p3@example.test", role: "customer_admin", password: "TestPass123" });
    token = (await loginCustomer(code, "p3@example.test", "TestPass123")).accessToken;
  });

  afterAll(async () => {
    await put("/settings/auto-close", { customerId: null, enabled: false, days: 7 });
    await patch(`/customers/${customerId}/status`, { status: "inactive" });
    await closeDb();
  });

  it("pins a new ticket to the default workflow and records its events", async () => {
    const ticket = await createTicket();
    const ds = await tenant();
    expect(await ds.getRepository(WorkflowInstance).countBy({ ticketId: ticket.id })).toBe(1);
    const view = (await get(url(ticket.id, "/workflow"))).body.data;
    expect(view.workflowName).toBe("Global Default Workflow");
    expect(view.availableTransitions.map((t: { statusId: string }) => t.statusId).sort()).toEqual(["OPEN", "REJECTED", "DUPLICATE", "CANCELLED"].map(sid).sort());
    const events = await ds.getRepository(OutboxEvent).findBy({ aggregateId: ticket.id });
    expect(events.map((e) => e.eventType)).toContain("TICKET_CREATED");
    expect(events.every((e) => e.status === "DELIVERED")).toBe(true);
  });

  it("rejects a stale version and a transition the workflow does not have", async () => {
    const ticket = await createTicket();
    const path = url(ticket.id, "/workflow/transition");
    const version = (await read(ticket.id)).version;
    expect((await post(path, { statusId: sid("OPEN"), version })).status).toBe(200);
    const stale = await post(path, { statusId: sid("REJECTED"), version, closureReason: "Late" });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe("TICKET_VERSION_CONFLICT");
    const bad = await post(path, { statusId: sid("CLOSED"), version: (await read(ticket.id)).version });
    expect(bad.body.error.code).toBe("INVALID_STATUS_TRANSITION");
    const history = (await get(url(ticket.id, "/workflow"))).body.data.history;
    expect(history.map((h: { result: string }) => h.result)).toEqual(["SUCCESS", "REJECTED"]);
  });

  it("applies one of two concurrent transitions", async () => {
    const ticket = await createTicket();
    const version = (await read(ticket.id)).version;
    const path = url(ticket.id, "/workflow/transition");
    const results = await Promise.all([post(path, { statusId: sid("OPEN"), version }), post(path, { statusId: sid("REJECTED"), version, closureReason: "x" })]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it("overrides only with a reason and still demands mandatory fields", async () => {
    const ticket = await createTicket();
    const path = url(ticket.id, "/workflow/override");
    const version = (await read(ticket.id)).version;
    const noSummary = await post(path, { statusId: sid("RESOLVED"), version, reason: "Fixed by phone" });
    expect(noSummary.body.error.code).toBe("RESOLUTION_SUMMARY_REQUIRED");
    const done = await post(path, { statusId: sid("RESOLVED"), version, reason: "Fixed by phone", resolutionSummary: "Fixed" });
    expect(done.status).toBe(200);
    expect(done.body.data.statusId).toBe(sid("RESOLVED"));
  });

  it("resumes a ticket on a customer reply, once, with the workflow's SLA pause override", async () => {
    // A customer-scoped workflow that pauses resolution while waiting for the customer.
    const created = await post("/workflows", { workflowName: unique("Scoped"), workflowCode: unique("WF"), customerId });
    expect(created.status).toBe(201);
    const draft = created.body.data.versions[0].id;
    const { definition } = (await get(`/workflows/versions/${draft}`)).body.data;
    definition.states.find((s: { statusId: string }) => s.statusId === sid("PENDING_CUSTOMER")).resolutionSlaPauseOverride = true;
    expect((await put(`/workflows/versions/${draft}`, definition)).status).toBe(200);
    expect((await post(`/workflows/versions/${draft}/publish`)).status).toBe(200);
    const id = created.body.data.id;
    expect((await post(`/workflows/${id}/activate`)).status).toBe(200);
    // A published version cannot be edited.
    expect((await put(`/workflows/versions/${draft}`, definition)).body.error.code).toBe("WORKFLOW_VERSION_IMMUTABLE");

    const ticketId = await inProgressTicket();
    expect((await get(url(ticketId, "/workflow"))).body.data.workflowName).toContain("Scoped");
    expect((await move(ticketId, "PENDING_CUSTOMER")).status).toBe(200);
    const ds = await tenant();
    const instance = await ds.getRepository(SlaInstance).findOneByOrFail({ ticket: { id: ticketId }, isActive: true });
    expect(await ds.getRepository(SlaPause).countBy({ slaInstance: { id: instance.id }, resumedAt: IsNull() })).toBe(1);

    expect((await portal(`/${ticketId}/comments`, { comment: "Here is the detail" })).status).toBe(201);
    expect((await portal(`/${ticketId}/comments`, { comment: "And more" })).status).toBe(201);
    expect((await read(ticketId)).statusId).toBe(sid("IN_PROGRESS"));
    const history = (await get(url(ticketId, "/workflow"))).body.data.history;
    expect(history.filter((h: { source: string }) => h.source === "CUSTOMER_REPLY")).toHaveLength(1);
    expect(await ds.getRepository(SlaPause).countBy({ slaInstance: { id: instance.id }, resumedAt: IsNull() })).toBe(0);

    // A second active workflow with the same scope is ambiguous.
    const twin = (await post("/workflows", { workflowName: "Twin", workflowCode: unique("WF"), customerId })).body.data;
    await post(`/workflows/versions/${twin.versions[0].id}/publish`);
    expect((await post(`/workflows/${twin.id}/activate`)).body.error.code).toBe("WORKFLOW_SCOPE_AMBIGUOUS");
    expect((await post(`/workflows/${id}/deactivate`)).status).toBe(200);
  });

  it("validates a definition before publishing it", async () => {
    const workflow = (await post("/workflows", { workflowName: "Broken", workflowCode: unique("WF"), customerId })).body.data;
    const draft = workflow.versions[0].id;
    await put(`/workflows/versions/${draft}`, { states: [{ statusId: sid("OPEN"), isInitial: true }], transitions: [] });
    const res = await post(`/workflows/versions/${draft}/publish`);
    expect(res.body.error.code).toBe("WORKFLOW_INVALID");
    await api().delete(`${API}/workflows/versions/${draft}`).set(authed(admin.accessToken)).expect(200);
  });

  it("auto-closes a resolved ticket when due, and not one the customer replied to", async () => {
    expect((await put("/settings/auto-close", { customerId: null, enabled: true, days: 3 })).status).toBe(200);
    const resolve = async () => {
      const ticketId = await inProgressTicket();
      expect((await move(ticketId, "RESOLVED", { resolutionSummary: "Done" })).status).toBe(200);
      return ticketId;
    };
    const quiet = await resolve();
    const replied = await resolve();
    await portal(`/${replied}/comments`, { comment: "Still checking" }).expect(201);
    const ds = await tenant();
    expect(await ds.getRepository(DueWork).countBy({ subjectId: quiet, status: "PENDING" })).toBe(1);
    expect(await ds.getRepository(DueWork).countBy({ subjectId: replied, status: "PENDING" })).toBe(0);

    await runWorkflowWorkerTick(new Date(Date.now() + 2 * 86_400_000));
    expect((await read(quiet)).statusId).toBe(sid("RESOLVED"));
    await runWorkflowWorkerTick(new Date(Date.now() + 4 * 86_400_000));
    expect((await read(quiet)).statusId).toBe(sid("CLOSED"));
    expect((await read(replied)).statusId).toBe(sid("RESOLVED"));
    // Reopening still works for the customer afterwards.
    expect((await portal(`/${quiet}/reopen`, { reason: "Back again" })).status).toBe(200);
  });
});
