import request from "supertest";
import { API, AuthedVendor, authed, closeDb, getApp, initDb, loginCustomer, loginSuperAdmin, loginVendor, unique } from "./helpers";
import { runWorkflowWorkerTick } from "../../src/modules/workflow/worker";

describe("Phase 3B: approvals, routing and linked tickets", () => {
  let admin: AuthedVendor;
  let engineer: AuthedVendor;
  let customerId: string;
  let token: string;
  let base: { applicationId: string; ticketTypeId: string; priorityId: string; severityId: string };
  let statuses: Array<{ id: string; code: string }>;

  const api = () => request(getApp());
  const as = (who: () => AuthedVendor) => ({
    get: (url: string, query: object = {}) => api().get(`${API}${url}`).query(query).set(authed(who().accessToken)),
    post: (url: string, body: object = {}) => api().post(`${API}${url}`).set(authed(who().accessToken)).send(body),
    put: (url: string, body: object) => api().put(`${API}${url}`).set(authed(who().accessToken)).send(body),
    patch: (url: string, body: object) => api().patch(`${API}${url}`).set(authed(who().accessToken)).send(body),
    del: (url: string) => api().delete(`${API}${url}`).set(authed(who().accessToken)),
  });
  const a = as(() => admin);
  const e = as(() => engineer);
  const list = async (url: string) => (await a.get(url, { pageSize: 100 })).body.data.items;
  const sid = (code: string) => statuses.find((s) => s.code === code)!.id;
  const url = (ticketId: string, path = "") => `/support/tickets/${customerId}/${ticketId}${path}`;
  const read = async (ticketId: string) => (await a.get(url(ticketId))).body.data;
  const move = (ticketId: string, code: string, extra: object = {}) => a.patch(url(ticketId, "/status"), { statusId: sid(code), ...extra });
  const portal = (path: string, body: object = {}) => api().post(`${API}/tickets${path}`).set(authed(token)).send(body);

  async function createTicket() {
    const req = api().post(`${API}/tickets`).set(authed(token));
    for (const [k, v] of Object.entries({ ...base, summary: "Phase 3B probe", description: "Probe" })) req.field(k, v);
    const res = await req;
    expect(res.status).toBe(201);
    return res.body.data;
  }

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();
    statuses = await list("/config/statuses");
    let app = (await list("/applications"))[0];
    if (!app) app = (await a.post("/applications", { name: "P3B App", code: unique("P3BAPP") })).body.data;
    base = {
      applicationId: app.id,
      ticketTypeId: (await list("/config/ticket-types"))[0].id,
      priorityId: (await list("/config/priorities")).find((p: { code: string }) => p.code === "P1").id,
      severityId: (await list("/config/severities"))[0].id,
    };
    const code = unique("P3B");
    customerId = (await a.post("/customers", { name: code, code, email: `${code.toLowerCase()}@example.test` })).body.data.id;
    await a.post(`/customers/${customerId}/users`, { firstName: "P3", lastName: "Admin", email: "p3b@example.test", role: "customer_admin", password: "TestPass123" });
    token = (await loginCustomer(code, "p3b@example.test", "TestPass123")).accessToken;

    const roles = (await a.get("/roles", { pageSize: 100 })).body.data;
    const role = (roles.items ?? roles).find((r: { name: string }) => r.name === "Support Engineer");
    const email = `${unique("eng").toLowerCase()}@example.test`;
    const created = await a.post("/users", { firstName: "Second", lastName: "Engineer", email, roleId: role.id, password: "TestPass123" });
    expect(created.status).toBe(201);
    engineer = await loginVendor(email, "TestPass123");
  });

  afterAll(async () => {
    await a.patch(`/customers/${customerId}/status`, { status: "inactive" });
    await closeDb();
  });

  it("blocks a guarded step until someone else approves it, override included", async () => {
    const definition = await a.post("/approval-definitions", {
      name: unique("Manager sign-off"),
      commentRequired: true,
      dueMinutes: 60,
      steps: [{ stepOrder: 1, name: "Engineer", approverType: "user", approverId: engineer.userId }],
    });
    expect(definition.status).toBe(201);

    const workflow = (await a.post("/workflows", { workflowName: unique("Approval"), workflowCode: unique("WF"), customerId })).body.data;
    const draft = workflow.versions[0].id;
    const { definition: graph } = (await a.get(`/workflows/versions/${draft}`)).body.data;
    const guarded = graph.transitions.find((t: { fromStatusId: string; toStatusId: string }) => t.fromStatusId === sid("IN_PROGRESS") && t.toStatusId === sid("RESOLVED"));
    expect(guarded).toBeDefined();
    guarded.approvalDefinitionId = definition.body.data.id;
    expect((await a.put(`/workflows/versions/${draft}`, graph)).status).toBe(200);
    expect((await a.post(`/workflows/versions/${draft}/publish`)).status).toBe(200);
    expect((await a.post(`/workflows/${workflow.id}/activate`)).status).toBe(200);

    const ticket = await createTicket();
    await a.patch(url(ticket.id, "/assign"), { assigneeId: admin.userId }).expect(200);
    await move(ticket.id, "IN_PROGRESS").expect(200);

    const early = await move(ticket.id, "RESOLVED", { resolutionSummary: "Done" });
    expect(early.body.error.code).toBe("APPROVAL_REQUIRED");
    const override = await a.post(url(ticket.id, "/workflow/override"), { statusId: sid("RESOLVED"), version: (await read(ticket.id)).version, reason: "Urgent", resolutionSummary: "Done" });
    expect(override.body.error.code).toBe("APPROVAL_REQUIRED");

    const view = (await a.get(url(ticket.id, "/workflow"))).body.data;
    const transition = view.availableTransitions.find((t: { statusId: string }) => t.statusId === sid("RESOLVED"));
    const requested = await a.post(url(ticket.id, "/approvals"), { transitionId: transition.transitionId });
    expect(requested.status).toBe(201);
    const id = requested.body.data.id;
    expect((await a.post(url(ticket.id, "/approvals"), { transitionId: transition.transitionId })).status).toBe(409);

    const inbox = (await e.get("/approvals")).body.data;
    expect(inbox.map((i: { approvalId: string }) => i.approvalId)).toContain(id);
    // The requester is not in the queue and cannot decide.
    expect((await a.post(`/approvals/${id}/approve`, { comment: "mine" })).status).toBe(404);
    expect((await e.post(`/approvals/${id}/approve`, {})).body.error.code).toBe("COMMENT_REQUIRED");
    const approved = await e.post(`/approvals/${id}/approve`, { comment: "Checked" });
    expect(approved.body.data.status).toBe("APPROVED");

    expect((await move(ticket.id, "RESOLVED", { resolutionSummary: "Done" })).status).toBe(200);
    // Used once: after reopening, the same step needs a new approval.
    await move(ticket.id, "REOPENED", { reopenReason: "Again" }).expect(200);
    await move(ticket.id, "ASSIGNED").expect(200);
    await move(ticket.id, "IN_PROGRESS").expect(200);
    expect((await move(ticket.id, "RESOLVED", { resolutionSummary: "Done" })).body.error.code).toBe("APPROVAL_REQUIRED");

    // Customers never see the internal approval trail.
    const seen = (await api().get(`${API}/tickets/${ticket.id}`).set(authed(token))).body.data;
    expect(seen.history.some((h: { eventType: string }) => h.eventType.startsWith("internal_"))).toBe(false);
    await a.post(`/workflows/${workflow.id}/deactivate`).expect(200);
  });

  it("runs sequential steps, delegation, a customer approver and expiry", async () => {
    const definition = (await a.post("/approval-definitions", {
      name: unique("Two step"),
      dueMinutes: 30,
      expiryAction: "NOTIFY",
      steps: [
        { stepOrder: 1, name: "Engineer", approverType: "user", approverId: engineer.userId },
        { stepOrder: 2, name: "Customer", approverType: "customer" },
      ],
    })).body.data;
    const workflow = (await a.post("/workflows", { workflowName: unique("Seq"), workflowCode: unique("WF"), customerId })).body.data;
    const draft = workflow.versions[0].id;
    const { definition: graph } = (await a.get(`/workflows/versions/${draft}`)).body.data;
    graph.transitions.find((t: { fromStatusId: string; toStatusId: string }) => t.fromStatusId === sid("IN_PROGRESS") && t.toStatusId === sid("RESOLVED")).approvalDefinitionId = definition.id;
    await a.put(`/workflows/versions/${draft}`, graph).expect(200);
    await a.post(`/workflows/versions/${draft}/publish`).expect(200);
    await a.post(`/workflows/${workflow.id}/activate`).expect(200);

    const start = async () => {
      const ticket = await createTicket();
      await a.patch(url(ticket.id, "/assign"), { assigneeId: admin.userId }).expect(200);
      await move(ticket.id, "IN_PROGRESS").expect(200);
      const t = (await a.get(url(ticket.id, "/workflow"))).body.data.availableTransitions.find((x: { statusId: string }) => x.statusId === sid("RESOLVED"));
      const res = await a.post(url(ticket.id, "/approvals"), { transitionId: t.transitionId });
      expect(res.status).toBe(201);
      return { ticketId: ticket.id as string, approvalId: res.body.data.id as string };
    };

    const first = await start();
    // The customer step is not open yet.
    expect((await portal(`/${first.ticketId}/approvals/${first.approvalId}/approve`)).body.error.code).toBe("NOT_AN_APPROVER");

    // A standing delegation lets the delegate act for the approver.
    const now = Date.now();
    await a.post("/approval-delegations", { fromUserId: engineer.userId, toUserId: admin.userId, startsAt: new Date(now - 60_000), endsAt: new Date(now + 60_000), reason: "Leave" }).expect(201);
    // The requester still cannot approve their own request, even as a delegate.
    expect((await a.post(`/approvals/${first.approvalId}/approve`)).body.error.code).toBe("SELF_APPROVAL");
    expect((await e.post(`/approvals/${first.approvalId}/approve`)).body.data.status).toBe("PENDING");

    const pending = (await api().get(`${API}/tickets/approvals/pending`).set(authed(token))).body.data;
    expect(pending.map((p: { id: string }) => p.id)).toContain(first.approvalId);
    await portal(`/${first.ticketId}/approvals/${first.approvalId}/approve`).expect(200);
    expect((await move(first.ticketId, "RESOLVED", { resolutionSummary: "Done" })).status).toBe(200);

    const second = await start();
    await runWorkflowWorkerTick(new Date(Date.now() + 3_600_000));
    expect((await a.get(url(second.ticketId, "/approvals"))).body.data[0].status).toBe("EXPIRED");
    expect((await e.get("/approvals")).body.data.map((i: { approvalId: string }) => i.approvalId)).not.toContain(second.approvalId);
    expect((await move(second.ticketId, "RESOLVED", { resolutionSummary: "Done" })).body.error.code).toBe("APPROVAL_REQUIRED");
    await a.post(`/workflows/${workflow.id}/deactivate`).expect(200);
  });

  it("routes a new ticket to the least loaded engineer and falls back when nothing matches", async () => {
    const level = (await list("/support-levels"))[0];
    const group = (await a.post("/support-groups", { name: unique("Queue"), supportLevelId: level.id })).body.data;
    expect((await a.post(`/support-groups/${group.id}/members`, { userId: engineer.userId })).status).toBe(201);
    await a.put("/routing-rules/settings", { fallbackGroupId: group.id, managerUserId: admin.userId }).expect(200);

    const rule = await a.post("/routing-rules", {
      name: unique("Customer rule"),
      priorityOrder: 5,
      conditions: { field: "customerId", operator: "equals", value: customerId },
      supportGroupId: group.id,
      strategy: "least_loaded",
    });
    expect(rule.status).toBe(201);
    const clash = await a.post("/routing-rules", { name: "Clash", priorityOrder: 5, conditions: { field: "customerId", operator: "equals", value: customerId }, strategy: "group", supportGroupId: group.id });
    expect(clash.body.error.code).toBe("ROUTING_RULE_CONFLICT");

    const routed = await read((await createTicket()).id);
    expect(routed.assignedTo).toBe(engineer.userId);
    expect(routed.supportGroupId).toBe(group.id);
    expect(routed.statusId).toBe(sid("ASSIGNED"));

    await a.put(`/routing-rules/${rule.body.data.id}`, { ...rule.body.data, conditions: { field: "customerId", operator: "equals", value: "nobody" } }).expect(200);
    const unmatched = await read((await createTicket()).id);
    expect(unmatched.assignedTo).toBeNull();
    expect(unmatched.supportGroupId).toBe(group.id);

    await a.del(`/routing-rules/${rule.body.data.id}`).expect(200);
    await a.put("/routing-rules/settings", { fallbackGroupId: null, managerUserId: null }).expect(200);
  });

  it("links tickets one level deep within the customer", async () => {
    const [p, c, d] = [await createTicket(), await createTicket(), await createTicket()];
    const add = (from: string, ticketNumber: string, relation: string) => a.post(url(from, "/links"), { ticketNumber, relation });

    const linked = await add(p.id, c.ticketNumber, "child");
    expect(linked.status).toBe(200);
    expect(linked.body.data.openChildren).toBe(1);
    expect((await add(p.id, p.ticketNumber, "related")).body.error.code).toBe("LINK_TO_SELF");
    expect((await add(c.id, p.ticketNumber, "related")).body.error.code).toBe("LINK_EXISTS");
    expect((await add(d.id, c.ticketNumber, "child")).body.error.code).toBe("LINK_HAS_PARENT");
    expect((await add(c.id, d.ticketNumber, "child")).body.error.code).toBe("LINK_DEPTH");
    expect((await add(d.id, "NOPE-1", "related")).body.error.code).toBe("LINK_TICKET_NOT_FOUND");
    expect((await read(c.id)).statusId).toBe(sid("NEW"));

    const linkId = linked.body.data.items[0].id;
    await a.del(url(p.id, `/links/${linkId}`)).expect(200);
    expect((await a.get(url(c.id, "/links"))).body.data.items).toHaveLength(0);
  });
});
