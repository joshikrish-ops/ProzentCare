import request from "supertest";
import { IsNull } from "typeorm";
import { API, AuthedVendor, authed, closeDb, getApp, initDb, loginCustomer, loginSuperAdmin, unique } from "./helpers";
import { AppDataSource } from "../../src/database/data-source";
import { Customer } from "../../src/entities/master/Customer";
import { Notification } from "../../src/entities/master/Notification";
import { AuditLog } from "../../src/entities/master/AuditLog";
import { SlaInstance } from "../../src/entities/tenant/SlaInstance";
import { SlaPause } from "../../src/entities/tenant/SlaPause";
import { tenantConnectionManager } from "../../src/database/tenant-connection-manager";
import { runSlaWorkerTick } from "../../src/modules/sla/workers/sla-worker";

describe("Phase 2: SLA management and escalation", () => {
  let admin: AuthedVendor;
  let customerId: string;
  let token: string;
  let base: { applicationId: string; ticketTypeId: string; priorityId: string; severityId: string };
  let statuses: Array<{ id: string; code: string; pausesSla: boolean; pausesResponseSla: boolean }>;
  let levels: Array<{ id: string; code: string }>;
  let l1Group: string;
  let l2Group: string;
  let policyId: string;
  let ticketId: string;

  const api = () => request(getApp());
  const get = (url: string, query: object = {}, as = admin.accessToken) => api().get(`${API}${url}`).query(query).set(authed(as));
  const post = (url: string, body: object) => api().post(`${API}${url}`).set(authed(admin.accessToken)).send(body);
  const put = (url: string, body: object) => api().put(`${API}${url}`).set(authed(admin.accessToken)).send(body);
  const patch = (url: string, body: object) => api().patch(`${API}${url}`).set(authed(admin.accessToken)).send(body);
  const list = async (url: string) => (await get(url, { pageSize: 100 })).body.data.items;
  const support = (path = "") => `/support/tickets/${customerId}/${ticketId}${path}`;
  const status = (code: string) => statuses.find((s) => s.code === code)!;

  async function createTicket() {
    const req = api().post(`${API}/tickets`).set(authed(token));
    for (const [k, v] of Object.entries({ ...base, summary: "Phase 2 probe", description: "Probe" })) req.field(k, v);
    const res = await req;
    expect(res.status).toBe(201);
    return res.body.data;
  }

  async function tenant() {
    const customer = await AppDataSource.getRepository(Customer).findOneByOrFail({ id: customerId });
    return tenantConnectionManager.getConnection(customer);
  }

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();
    statuses = await list("/config/statuses");
    levels = await list("/support-levels");
    let app = (await list("/applications"))[0];
    if (!app) app = (await post("/applications", { name: "P2 App", code: unique("P2APP") })).body.data;
    const priorities = await list("/config/priorities");
    base = {
      applicationId: app.id,
      ticketTypeId: (await list("/config/ticket-types"))[0].id,
      priorityId: priorities.find((p: { code: string }) => p.code === "P1").id,
      severityId: (await list("/config/severities"))[0].id,
    };
    const code = unique("P2IT");
    customerId = (await post("/customers", { name: code, code, email: `${code.toLowerCase()}@example.test` })).body.data.id;
    await post(`/customers/${customerId}/users`, { firstName: "P2", lastName: "Admin", email: "p2@example.test", role: "customer_admin", password: "TestPass123" });
    token = (await loginCustomer(code, "p2@example.test", "TestPass123")).accessToken;

    const group = async (level: string) =>
      (await post("/support-groups", { name: unique(`${level}grp`), supportLevelId: levels.find((l) => l.code === level)!.id })).body.data.id;
    l1Group = await group("L1");
    l2Group = await group("L2");
    for (const id of [l1Group, l2Group]) expect((await post(`/support-groups/${id}/members`, { userId: admin.userId })).status).toBe(201);
  });

  afterAll(async () => {
    if (policyId) await put(`/sla/policies/${policyId}/deactivate`, {});
    await patch(`/customers/${customerId}/status`, { status: "inactive" });
    await closeDb();
  });

  it("applies the seeded default policy to a ticket nothing else covers", async () => {
    const ticket = await createTicket();
    expect(ticket.sla.response.state).toBe("RUNNING");
    expect(ticket.sla.response.timeMinutes).toBe(60);
    expect(ticket.sla.resolution.timeMinutes).toBe(480);
  });

  it("creates a customer policy and refuses a second active one with the same scope", async () => {
    const make = async () => {
      const policy = (await post("/sla/policies", { name: unique("P2 policy"), customerId })).body.data;
      const version = await post(`/sla/policies/${policy.id}/versions`, {
        calculationMode: "24x7",
        rules: [{ priorityId: base.priorityId, responseTimeMinutes: 60, resolutionTimeMinutes: 480, warningThresholdPercent: 50, criticalThresholdPercent: 80 }],
      });
      expect(version.status).toBe(201);
      return policy.id as string;
    };
    policyId = await make();
    expect((await put(`/sla/policies/${policyId}/activate`, {})).status).toBe(200);
    const clash = await put(`/sla/policies/${await make()}/activate`, {});
    expect(clash.status).toBe(409);
    expect(clash.body.error.code).toBe("SLA_POLICY_CONFLICT");
  });

  it("pauses only the resolution clock for a status set that way, and extends only that due time", async () => {
    const waiting = status("PENDING_CUSTOMER") ?? statuses.find((s) => /PENDING|WAITING/.test(s.code))!;
    const updated = await put(`/config/statuses/${waiting.id}`, { pausesSla: true, pausesResponseSla: false });
    expect(updated.status).toBe(200);

    const ticket = await createTicket();
    ticketId = ticket.id;
    expect(ticket.sla.resolution.timeMinutes).toBe(480);
    const dueBefore = ticket.sla.resolution.dueAt;

    for (const code of ["OPEN", "ASSIGNED", "IN_PROGRESS"]) {
      expect([code, (await patch(support("/status"), { statusId: status(code).id })).status]).toEqual([code, 200]);
    }
    const paused = await patch(support("/status"), { statusId: waiting.id });
    expect(paused.status).toBe(200);
    expect(paused.body.data.sla.response.state).toBe("RUNNING");
    expect(paused.body.data.sla.resolution.state).toBe("PAUSED");

    // Make the pause look ten minutes old; due times move in whole minutes.
    const pauses = (await tenant()).getRepository(SlaPause);
    const open = await pauses.findOneOrFail({ where: { slaInstance: { ticket: { id: ticketId } }, resumedAt: IsNull() } });
    await pauses.update({ id: open.id }, { pausedAt: new Date(Date.now() - 10 * 60_000) });
    const resumed = await patch(support("/status"), { statusId: status("IN_PROGRESS").id });
    expect(resumed.body.data.sla.resolution.state).toBe("RUNNING");
    expect(new Date(resumed.body.data.sla.resolution.dueAt).getTime()).toBeGreaterThan(new Date(dueBefore).getTime());
    await put(`/config/statuses/${waiting.id}`, { pausesSla: waiting.pausesSla, pausesResponseSla: waiting.pausesResponseSla });
  });

  it("requires a reason to escalate and keeps escalation invisible to the customer", async () => {
    expect((await patch(support("/escalate"), { targetSupportGroupId: l1Group })).status).toBe(400);
    const escalated = await patch(support("/escalate"), { targetSupportGroupId: l1Group, notes: "INTERNAL-REASON needs triage" });
    expect(escalated.status).toBe(200);
    expect(escalated.body.data.escalations[0].escalatedByName).toBeTruthy();
    const manual = await AppDataSource.getRepository(Notification).find({ where: { ticketId, type: "MANUAL_ESCALATION" } });
    expect(manual.length).toBeGreaterThan(0);
    expect(await AppDataSource.getRepository(Notification).find({ where: { ticketId, type: "TICKET_ESCALATED" } })).toHaveLength(0);

    const seen = await get(`/tickets/${ticketId}`, {}, token);
    expect(seen.body.data).toMatchObject({ supportGroupName: null, supportLevelName: null, escalationLevel: 0, escalations: [] });
    expect(seen.body.data.sla.events).toEqual([]);
    expect(JSON.stringify(seen.body)).not.toContain("INTERNAL-REASON");
    expect(JSON.stringify(seen.body)).not.toMatch(/scalated/);
    const sla = await get(`/tickets/${ticketId}/sla`, {}, token);
    expect(sla.body.data.resolution.dueAt).toBeTruthy();
    expect(sla.body.data.pauses).toEqual([]);
    expect((await get(`/support/tickets/${customerId}/${ticketId}/escalations`, {}, token)).status).toBe(401);

    expect((await get(support("/sla"))).body.data.pauses).toHaveLength(1);
    expect((await get(support("/sla/history"))).body.data).toHaveLength(1);
    expect((await get(support("/escalations"))).body.data).toHaveLength(1);
  });

  it("warns, breaches and auto-escalates upwards from the worker", async () => {
    const rule = await post("/escalation/rules", { name: unique("P2 breach"), triggerType: "SLA_BREACH", targetSupportGroupId: l2Group, customerId });
    expect(rule.status).toBe(201);
    await patch(support("/assign"), { assigneeId: admin.userId });

    const ds = await tenant();
    const repo = ds.getRepository(SlaInstance);
    const instance = await repo.findOneOrFail({ where: { ticket: { id: ticketId }, isActive: true } });
    // Pretend the ticket has been open long enough for the resolution time to have passed.
    await repo.update({ id: instance.id }, { resolutionDueAt: new Date(Date.now() - 60_000) });
    // A page size of one: every active instance must still be reached.
    await runSlaWorkerTick(1);

    const after = (await get(support())).body.data;
    expect(after.sla.resolution.state).toBe("BREACHED");
    expect(after.supportGroupId).toBe(l2Group);
    expect(after.assignedTo).toBeNull();
    expect(after.escalations[0].triggerType).toBe("SLA_BREACH");
    expect((await AppDataSource.getRepository(Notification).find({ where: { ticketId, type: "TICKET_ESCALATED" } })).length).toBeGreaterThan(0);

    const notes = await AppDataSource.getRepository(Notification).find({ where: { recipientId: admin.userId } });
    expect(notes.map((n) => n.type)).toEqual(expect.arrayContaining(["SLA_BREACHED"]));
    const started = await AppDataSource.getRepository(Notification).find({ where: { ticketId, type: "SLA_STARTED" } });
    expect(started.length).toBeGreaterThan(0);
    const audit = await AppDataSource.getRepository(AuditLog).find({ where: { entityId: ticketId } });
    expect(audit.map((a) => a.action)).toEqual(expect.arrayContaining(["SLA_ASSIGNED", "SLA_STARTED", "SLA_PAUSED", "SLA_RESUMED", "SLA_BREACHED"]));

    await runSlaWorkerTick();
    expect((await get(support())).body.data.escalations).toHaveLength(2);
    await api().delete(`${API}/escalation/rules/${rule.body.data.id}`).set(authed(admin.accessToken));
  });

  it("filters the queue by escalation, level, breach and due time", async () => {
    const l2 = levels.find((l) => l.code === "L2")!.id;
    for (const query of [{ escalated: "true" }, { supportLevelId: l2 }, { slaStatus: "BREACHED" }, { slaPolicyId: policyId, dueBefore: new Date(Date.now() + 30 * 86400000).toISOString() }]) {
      const res = await get("/support/tickets", { customerId, ...query });
      expect(res.status).toBe(200);
      expect(res.body.data.items.map((t: { id?: string; ticketId?: string }) => t.id ?? t.ticketId)).toEqual([ticketId]);
    }
  });

  it("serves every SLA report, as data and CSV", async () => {
    for (const key of ["response", "resolution", "compliance-by-application", "compliance-by-engineer", "aging", "escalation-history"]) {
      const res = await get(`/reports/sla/table/${key}`, { customerId });
      expect([key, res.status]).toEqual([key, 200]);
      expect([key, res.body.data.rows.length > 0]).toEqual([key, true]);
      const csv = await get(`/reports/sla/table/${key}/export`, { customerId });
      expect(csv.text.split("\n")[0]).toContain(res.body.data.columns[0]);
    }
  });

  it("reports SLA and support-level figures on the dashboards", async () => {
    const res = await get("/dashboards/support", { customerId });
    expect(res.body.data.sla.resolutionBreached).toBe(1);
    expect(res.body.data.bySupportLevel.find((s: { label: string }) => s.label === "L2").count).toBe(1);
  });

  it("saves calendar breaks and part-day holidays", async () => {
    const calendar = (await post("/business-calendars", { name: unique("P2 cal"), timezone: "Asia/Singapore" })).body.data;
    const hours = [0, 1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
      dayOfWeek, isWorkingDay: true, startTime: "09:00", endTime: "18:00", breakStartTime: "12:00", breakEndTime: "13:00",
    }));
    const saved = await put(`/business-calendars/${calendar.id}/hours`, { hours });
    expect(saved.status).toBe(200);
    expect(saved.body.data[0].breakStartTime).toBe("12:00");
    const holiday = await post(`/business-calendars/${calendar.id}/holidays`, { date: "2027-02-05", name: "Eve", startTime: "13:00", endTime: "18:00" });
    expect(holiday.body.data).toMatchObject({ startTime: "13:00", endTime: "18:00" });
  });

  it("marks a ticket NOT_ASSIGNED and tells the managers when no policy applies", async () => {
    const active = (await list("/sla/policies")).filter((p: { isActive: boolean }) => p.isActive);
    for (const p of active) await put(`/sla/policies/${p.id}/deactivate`, {});
    try {
      const ticket = await createTicket();
      expect(ticket.sla).toBeNull();
      const res = await get("/support/tickets", { customerId, slaStatus: "NOT_ASSIGNED" });
      expect(res.body.data.items).toHaveLength(1);
      const notes = await AppDataSource.getRepository(Notification).find({ where: { recipientId: admin.userId, ticketId: ticket.id } });
      expect(notes.map((n) => n.type)).toContain("SLA_NOT_ASSIGNED");
    } finally {
      for (const p of active) await put(`/sla/policies/${p.id}/activate`, {});
    }
  });
});
