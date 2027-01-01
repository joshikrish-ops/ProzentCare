import request from "supertest";
import { API, authed, closeDb, getApp, initDb, loginSuperAdmin, unique, AuthedVendor } from "./helpers";
import { customersRepository } from "../../src/modules/customers/customers.repository";
import { tenantConnectionManager } from "../../src/database/tenant-connection-manager";
import { SlaInstance } from "../../src/entities/tenant/SlaInstance";
import { SlaEvent } from "../../src/entities/tenant/SlaEvent";
import { TicketEscalation } from "../../src/entities/tenant/TicketEscalation";
import { runSlaWorkerTick } from "../../src/modules/sla/workers/sla-worker";

/**
 * Sprint 28 "Performance/concurrency testing" — the Phase 2 analogue of
 * Sprint 10's own `scripts/perf/loadTest.ts` ticket-numbering uniqueness
 * check, but as a permanent, CI-enforced integration test rather than a
 * manually-run script, since this is a correctness property (not a latency
 * number) worth guarding on every run.
 *
 * `sla-worker.ts`'s own `writeEventOnce()` doc comment already names the
 * risk this test exercises for real: "a duplicate-key error from save() as
 * defense-in-depth against two overlapping ticks... that race should be
 * rare, not routine." This test makes it happen on purpose — several
 * concurrent `runSlaWorkerTick()` calls against one already-breached
 * instance — and asserts the DB-level unique constraint on
 * `(sla_instance_id, event_type, threshold)` actually holds under real
 * concurrent writes, not just in the single-threaded unit tests
 * (`slaWorker.test.ts`) that mock the repository and can't exercise a real
 * race at all. It also asserts the escalation evaluator's own "already at
 * target support group" idempotency guard (§6, Sprint 25) holds under the
 * same concurrent load, so a ticket is never double-escalated by two
 * overlapping ticks either.
 */
describe("Sprint 28: SLA Worker concurrency — no duplicate events or double-escalation under overlapping ticks", () => {
  let admin: AuthedVendor;
  let customerId: string;
  let customerCode: string;

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();
  });

  afterAll(async () => {
    if (customerId) {
      await request(getApp()).patch(`${API}/customers/${customerId}/status`).set(authed(admin.accessToken)).send({ status: "inactive" });
    }
    await closeDb();
  });

  it("writes exactly one RESPONSE_BREACH event and escalates exactly once when several worker ticks overlap on the same breaching instance", async () => {
    // --- Reference data ---
    const [apps, types, priorities, severities] = await Promise.all([
      request(getApp()).get(`${API}/applications?pageSize=100`).set(authed(admin.accessToken)),
      request(getApp()).get(`${API}/config/ticket-types?pageSize=100`).set(authed(admin.accessToken)),
      request(getApp()).get(`${API}/config/priorities?pageSize=100`).set(authed(admin.accessToken)),
      request(getApp()).get(`${API}/config/severities?pageSize=100`).set(authed(admin.accessToken)),
    ]);
    const applicationId = apps.body.data.items[0].id;
    const ticketTypeId = types.body.data.items[0].id;
    const priorityId = priorities.body.data.items[0].id;
    const severityId = severities.body.data.items[0].id;

    // --- Disposable customer, scoped SLA policy, support group + escalation rule ---
    customerCode = unique("S28CONC");
    const customerRes = await request(getApp())
      .post(`${API}/customers`)
      .set(authed(admin.accessToken))
      .send({ name: `Sprint 28 concurrency ${customerCode}`, code: customerCode, email: `${customerCode.toLowerCase()}@example.test` });
    expect(customerRes.status).toBe(201);
    customerId = customerRes.body.data.id;

    const policyRes = await request(getApp())
      .post(`${API}/sla/policies`)
      .set(authed(admin.accessToken))
      .send({ name: `Concurrency probe policy ${customerCode}`, customerId });
    expect(policyRes.status).toBe(201);
    const policyId = policyRes.body.data.id;

    const versionRes = await request(getApp())
      .post(`${API}/sla/policies/${policyId}/versions`)
      .set(authed(admin.accessToken))
      .send({ calculationMode: "24x7", rules: [{ priorityId, responseTimeMinutes: 5, resolutionTimeMinutes: 30 }] });
    expect(versionRes.status).toBe(201);

    const activateRes = await request(getApp()).put(`${API}/sla/policies/${policyId}/activate`).set(authed(admin.accessToken));
    expect(activateRes.status).toBe(200);

    const groupRes = await request(getApp())
      .post(`${API}/support-groups`)
      .set(authed(admin.accessToken))
      .send({ name: `Concurrency probe group ${customerCode}`, supportLevelId: (await request(getApp()).get(`${API}/support-levels?pageSize=1`).set(authed(admin.accessToken))).body.data.items[0].id });
    expect(groupRes.status).toBe(201);

    const ruleRes = await request(getApp())
      .post(`${API}/escalation/rules`)
      .set(authed(admin.accessToken))
      .send({ name: `Concurrency probe rule ${customerCode}`, slaPolicyId: policyId, triggerType: "SLA_BREACH", targetSupportGroupId: groupRes.body.data.id });
    expect(ruleRes.status).toBe(201);

    // --- Tenant user + ticket (auto-resolves the customer-scoped policy above) ---
    await request(getApp())
      .post(`${API}/customers/${customerId}/users`)
      .set(authed(admin.accessToken))
      .send({ firstName: "Concurrency", lastName: "Probe", email: "probe@example.test", role: "customer_admin", password: "TestPass123" });
    const tenantLogin = await request(getApp())
      .post(`${API}/auth/customer-login`)
      .send({ customerCode, email: "probe@example.test", password: "TestPass123" });
    expect(tenantLogin.status).toBe(200);
    const tenantToken: string = tenantLogin.body.data.accessToken;

    const ticketRes = await request(getApp())
      .post(`${API}/tickets`)
      .set(authed(tenantToken))
      .send({ applicationId, ticketTypeId, priorityId, severityId, summary: "Concurrency probe ticket", description: "Backdated to force a breach." });
    expect(ticketRes.status).toBe(201);
    const ticketId = ticketRes.body.data.id;
    expect(ticketRes.body.data.sla).not.toBeNull();

    // --- Backdate the real SlaInstance's responseDueAt directly in the tenant store, forcing a breach ---
    const customer = await customersRepository.findById(customerId);
    const tenantDs = await tenantConnectionManager.getConnection(customer!);
    const slaInstanceRepo = tenantDs.getRepository(SlaInstance);
    const instance = await slaInstanceRepo.findOneOrFail({ where: { ticket: { id: ticketId } } });
    instance.responseDueAt = new Date(Date.now() - 60_000);
    await slaInstanceRepo.save(instance);

    // --- The actual concurrency probe: several overlapping worker ticks ---
    // Kept modest (not higher) deliberately: this sandbox has accumulated
    // many leftover customers/tenants across every prior sprint's own live
    // testing (see test/integration/README.md's documented "minor, expected
    // accumulation" precedent), and each tick fans out across every one of
    // them — a higher value was observed to exhaust Postgres's own
    // connection limit (`sorry, too many clients already`), which the
    // worker's per-instance/per-customer try/catch correctly absorbed
    // without crashing or corrupting state, but which is a real capacity
    // finding worth flagging (see the Sprint 28 log entry), not something
    // to paper over by cranking concurrency down until the symptom hides.
    const TICK_CONCURRENCY = 4;
    await Promise.all(Array.from({ length: TICK_CONCURRENCY }, () => runSlaWorkerTick()));

    // --- Assertions: exactly one breach event, exactly one escalation — never duplicated by the race ---
    const eventRepo = tenantDs.getRepository(SlaEvent);
    const breachEvents = await eventRepo.find({ where: { slaInstance: { id: instance.id }, eventType: "RESPONSE_BREACH" } });
    expect(breachEvents.length).toBe(1);

    const escalationRepo = tenantDs.getRepository(TicketEscalation);
    const escalations = await escalationRepo.find({ where: { ticket: { id: ticketId } } });
    expect(escalations.length).toBe(1);
    expect(escalations[0].triggerType).toBe("SLA_BREACH");

    // A second round of ticks against the now-already-breached, already-escalated
    // instance must be a correct no-op on both counts — not just the first
    // concurrent burst.
    await Promise.all(Array.from({ length: TICK_CONCURRENCY }, () => runSlaWorkerTick()));
    const breachEventsAfterSecondRound = await eventRepo.find({ where: { slaInstance: { id: instance.id }, eventType: "RESPONSE_BREACH" } });
    expect(breachEventsAfterSecondRound.length).toBe(1);
    const escalationsAfterSecondRound = await escalationRepo.find({ where: { ticket: { id: ticketId } } });
    expect(escalationsAfterSecondRound.length).toBe(1);

    // --- Cleanup: deactivate the policy/rule so they don't fire against unrelated tickets on a later tick ---
    await request(getApp()).delete(`${API}/escalation/rules/${ruleRes.body.data.id}`).set(authed(admin.accessToken));
    await request(getApp()).put(`${API}/sla/policies/${policyId}/deactivate`).set(authed(admin.accessToken));
  }, 30000);
});
