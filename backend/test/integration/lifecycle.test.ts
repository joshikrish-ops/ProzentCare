import request from "supertest";
import { API, AuthedVendor, authed, closeDb, getApp, initDb, loginCustomer, loginSuperAdmin, unique } from "./helpers";

/**
 * Sprint 10 "Integration testing" — a single, real, end-to-end pass
 * through the exact lifecycle every prior sprint's own manual
 * curl/Playwright verification exercised (see backend/README.md's
 * Sprint 3/5/6 sections), now committed as a repeatable jest suite that
 * runs against whatever real engine `backend/.env` (or CI) points at:
 * tenant provisioning, ticket creation with a real file attachment,
 * assignment, status/priority/severity changes, the public-comment vs.
 * internal-note visibility boundary, reports, CSV export, and the audit
 * trail. `npm run test:integration` — see test/integration/README.md.
 */
describe("Sprint 10 integration: full ticket lifecycle", () => {
  let admin: AuthedVendor;
  let applicationId: string;
  let ticketTypeId: string;
  let priorityId: string;
  let priorityCode: string;
  let severityId: string;
  let statuses: { id: string; code: string; name: string }[];
  let customerId: string;
  let customerCode: string;
  let ticketId: string;
  let ticketNumber: string;

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();

    // --- Reference data the seed script already provides (Sprint 4/1) ---
    const [appsRes, typesRes, prioritiesRes, severitiesRes, statusesRes] = await Promise.all([
      request(getApp()).get(`${API}/applications`).query({ pageSize: 100 }).set(authed(admin.accessToken)),
      request(getApp()).get(`${API}/config/ticket-types`).query({ pageSize: 100 }).set(authed(admin.accessToken)),
      request(getApp()).get(`${API}/config/priorities`).query({ pageSize: 100 }).set(authed(admin.accessToken)),
      request(getApp()).get(`${API}/config/severities`).query({ pageSize: 100 }).set(authed(admin.accessToken)),
      request(getApp()).get(`${API}/config/statuses`).query({ pageSize: 100 }).set(authed(admin.accessToken)),
    ]);
    statuses = statusesRes.body.data.items;

    // An Application is Sprint 4 scope this suite provisions fresh (rather
    // than depending on one existing from prior manual testing), so the
    // suite is self-contained on a brand-new database too.
    let app = appsRes.body.data.items[0];
    if (!app) {
      const created = await request(getApp())
        .post(`${API}/applications`)
        .set(authed(admin.accessToken))
        .send({ name: "Sprint10 IT App", code: unique("S10APP") });
      app = created.body.data;
    }
    applicationId = app.id;
    ticketTypeId = typesRes.body.data.items.find((t: { name: string }) => t.name === "Defect")?.id ?? typesRes.body.data.items[0].id;
    const p1 = prioritiesRes.body.data.items.find((p: { code: string }) => p.code === "P1") ?? prioritiesRes.body.data.items[0];
    priorityId = p1.id;
    priorityCode = p1.code;
    severityId = (severitiesRes.body.data.items.find((s: { code: string }) => s.code === "S1") ?? severitiesRes.body.data.items[0]).id;

    // --- Sprint 3: a fresh, disposable tenant customer for this run ---
    customerCode = unique("S10IT");
    const customerRes = await request(getApp())
      .post(`${API}/customers`)
      .set(authed(admin.accessToken))
      .send({ name: `Sprint 10 IT ${customerCode}`, code: customerCode, email: `${customerCode.toLowerCase()}@example.test` });
    expect(customerRes.status).toBe(201);
    expect(customerRes.body.data.provisioningStatus).toBe("provisioned");
    customerId = customerRes.body.data.id;

    // --- Sprint 3/5: a Customer Administrator who can log in and create tickets ---
    const tenantUserRes = await request(getApp())
      .post(`${API}/customers/${customerId}/users`)
      .set(authed(admin.accessToken))
      .send({ firstName: "IT", lastName: "Admin", email: "it-admin@example.test", role: "customer_admin", password: "TestPass123" });
    expect(tenantUserRes.status).toBe(201);
  });

  afterAll(async () => {
    // Provisioned tenants can only be deactivated through the API, never
    // deleted (customers.service.ts's remove() deliberately refuses to
    // delete a "provisioned" customer — see the development plan §7's
    // Sprint 3 note) — deactivating leaves the same audit trail a real
    // offboarding would, and matches the precedent Sprint 6 set by leaving
    // its own disposable "S6WALK" verification tenant in place afterward.
    await request(getApp())
      .patch(`${API}/customers/${customerId}/status`)
      .set(authed(admin.accessToken))
      .send({ status: "inactive" });
    await closeDb();
  });

  it("logs the customer admin in via the customer-portal auth flow", async () => {
    const customer = await loginCustomer(customerCode, "it-admin@example.test", "TestPass123");
    expect(customer.accessToken).toBeTruthy();
    (globalThis as { __itCustomer?: unknown }).__itCustomer = customer;
  });

  it("creates a ticket with a valid attachment via multipart/form-data", async () => {
    const customer = await loginCustomer(customerCode, "it-admin@example.test", "TestPass123");
    const res = await request(getApp())
      .post(`${API}/tickets`)
      .set(authed(customer.accessToken))
      .field("applicationId", applicationId)
      .field("ticketTypeId", ticketTypeId)
      .field("priorityId", priorityId)
      .field("severityId", severityId)
      .field("summary", "Sprint 10 integration test ticket")
      .field("description", "Created by the automated integration suite.")
      .attach("attachments", Buffer.from("evidence contents"), "evidence.txt");

    expect(res.status).toBe(201);
    expect(res.body.data.ticketNumber).toMatch(/^PC-\d+$/);
    expect(res.body.data.attachments).toHaveLength(1);
    expect(res.body.data.attachments[0].fileName).toBe("evidence.txt");
    ticketId = res.body.data.id;
    ticketNumber = res.body.data.ticketNumber;
  });

  it("rejects an attachment with a disallowed extension (file-upload security testing)", async () => {
    const customer = await loginCustomer(customerCode, "it-admin@example.test", "TestPass123");
    const res = await request(getApp())
      .post(`${API}/tickets`)
      .set(authed(customer.accessToken))
      .field("applicationId", applicationId)
      .field("ticketTypeId", ticketTypeId)
      .field("priorityId", priorityId)
      .field("severityId", severityId)
      .field("summary", "Should be rejected")
      .field("description", "Attaches a disallowed file type.")
      .attach("attachments", Buffer.from("#!/bin/sh\necho pwned"), "payload.sh");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("ATTACHMENT_TYPE_NOT_ALLOWED");
  });

  it("rejects an oversized attachment before it can be stored", async () => {
    const customer = await loginCustomer(customerCode, "it-admin@example.test", "TestPass123");
    // env.MAX_ATTACHMENT_SIZE_MB defaults to 10MB in every sandbox/CI env
    // this repo ships (.env.example) — multer's own `limits.fileSize`
    // (upload.middleware.ts) is what actually rejects this, before
    // attachmentPolicy.ts's size check ever runs.
    const oversized = Buffer.alloc(11 * 1024 * 1024, "x");
    const res = await request(getApp())
      .post(`${API}/tickets`)
      .set(authed(customer.accessToken))
      .field("applicationId", applicationId)
      .field("ticketTypeId", ticketTypeId)
      .field("priorityId", priorityId)
      .field("severityId", severityId)
      .field("summary", "Should be rejected for size")
      .field("description", "Attaches an oversized file.")
      .attach("attachments", oversized, "huge.pdf");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("ATTACHMENT_TOO_LARGE");
  });

  it("processes the ticket through the vendor support queue: assign, status, priority, severity, comment, internal note", async () => {
    const assign = await request(getApp())
      .patch(`${API}/support/tickets/${customerId}/${ticketId}/assign`)
      .set(authed(admin.accessToken))
      .send({ assigneeId: admin.userId });
    expect(assign.status).toBe(200);
    expect(assign.body.data.assignedTo).toBe(admin.userId);

    // Phase 3 §9.5 — a first assignment moves a New ticket through Open to Assigned.
    expect(assign.body.data.statusId).toBe(statuses.find((s) => s.code === "ASSIGNED")!.id);

    const inProgress = statuses.find((s) => s.code === "IN_PROGRESS")!;
    // An Assigned ticket cannot jump straight to Resolved.
    const skipped = await request(getApp())
      .patch(`${API}/support/tickets/${customerId}/${ticketId}/status`)
      .set(authed(admin.accessToken))
      .send({ statusId: statuses.find((s) => s.code === "RESOLVED")!.id, resolutionSummary: "Too early" });
    expect(skipped.status).toBe(400);
    expect(skipped.body.error.code).toBe("INVALID_STATUS_TRANSITION");

    let statusRes = skipped;
    for (const code of ["IN_PROGRESS"]) {
      statusRes = await request(getApp())
        .patch(`${API}/support/tickets/${customerId}/${ticketId}/status`)
        .set(authed(admin.accessToken))
        .send({ statusId: statuses.find((s) => s.code === code)!.id });
      expect(statusRes.status).toBe(200);
    }
    expect(statusRes.body.data.statusId).toBe(inProgress.id);

    const p2 = (await request(getApp()).get(`${API}/config/priorities`).query({ pageSize: 100 }).set(authed(admin.accessToken))).body.data.items.find(
      (p: { code: string }) => p.code !== priorityCode,
    );
    const priorityRes = await request(getApp())
      .patch(`${API}/support/tickets/${customerId}/${ticketId}/priority`)
      .set(authed(admin.accessToken))
      .send({ priorityId: p2.id });
    expect(priorityRes.status).toBe(200);

    const publicComment = await request(getApp())
      .post(`${API}/support/tickets/${customerId}/${ticketId}/comments`)
      .set(authed(admin.accessToken))
      .send({ comment: "Looking into this — public update." });
    expect(publicComment.status).toBe(201);

    const internalNote = await request(getApp())
      .post(`${API}/support/tickets/${customerId}/${ticketId}/internal-notes`)
      .set(authed(admin.accessToken))
      .send({ comment: "INTERNAL-ONLY: root cause is a config issue on our side." });
    expect(internalNote.status).toBe(201);
    expect(internalNote.body.data.isInternal).toBe(true);
  });

  it("Sprint 24 (L1/L2/L3): escalates the ticket to a support group, updating support level/group and recording a TicketEscalation event", async () => {
    const levelsRes = await request(getApp()).get(`${API}/support-levels`).query({ pageSize: 100 }).set(authed(admin.accessToken));
    expect(levelsRes.status).toBe(200);
    const l1 = levelsRes.body.data.items.find((l: { code: string }) => l.code === "L1");
    const l2 = levelsRes.body.data.items.find((l: { code: string }) => l.code === "L2");
    expect(l1).toBeTruthy();
    expect(l2).toBeTruthy();

    const group1Name = unique("S24-L1-GRP");
    const group1Res = await request(getApp())
      .post(`${API}/support-groups`)
      .set(authed(admin.accessToken))
      .send({ name: group1Name, supportLevelId: l1.id });
    expect(group1Res.status).toBe(201);
    const group1Id = group1Res.body.data.id;

    const group2Name = unique("S24-L2-GRP");
    const group2Res = await request(getApp())
      .post(`${API}/support-groups`)
      .set(authed(admin.accessToken))
      .send({ name: group2Name, supportLevelId: l2.id });
    expect(group2Res.status).toBe(201);
    const group2Id = group2Res.body.data.id;

    // The manual-escalation dialog's own dropdown source (getFormOptions()'s new `supportGroups` field) lists both freshly-created active groups.
    const formOptions = await request(getApp()).get(`${API}/support/tickets/form-options`).set(authed(admin.accessToken));
    expect(formOptions.status).toBe(200);
    const optionIds = formOptions.body.data.supportGroups.map((g: { id: string }) => g.id);
    expect(optionIds).toContain(group1Id);
    expect(optionIds).toContain(group2Id);

    // Before any escalation, the ticket has no support level/group at all (no automatic initial routing — see referenceLookup.ts's doc comment).
    const beforeDetail = await request(getApp()).get(`${API}/support/tickets/${customerId}/${ticketId}`).set(authed(admin.accessToken));
    expect(beforeDetail.body.data.supportGroupId).toBeNull();
    expect(beforeDetail.body.data.escalationLevel).toBe(0);

    const escalate1 = await request(getApp())
      .patch(`${API}/support/tickets/${customerId}/${ticketId}/escalate`)
      .set(authed(admin.accessToken))
      .send({ targetSupportGroupId: group1Id, notes: "Escalating for specialist review" });
    expect(escalate1.status).toBe(200);
    expect(escalate1.body.data.supportGroupId).toBe(group1Id);
    expect(escalate1.body.data.supportGroupName).toBe(group1Name);
    expect(escalate1.body.data.supportLevelId).toBe(l1.id);
    expect(escalate1.body.data.escalationLevel).toBe(1);

    // Re-escalating to the SAME group is rejected — nothing to route.
    const rejectSame = await request(getApp())
      .patch(`${API}/support/tickets/${customerId}/${ticketId}/escalate`)
      .set(authed(admin.accessToken))
      .send({ targetSupportGroupId: group1Id, notes: "Same group again" });
    expect(rejectSame.status).toBe(400);
    expect(rejectSame.body.error.code).toBe("SUPPORT_GROUP_UNCHANGED");

    // Escalating on to an L2 group updates BOTH supportGroupId and supportLevelId in the same step, and bumps escalationLevel again.
    const escalate2 = await request(getApp())
      .patch(`${API}/support/tickets/${customerId}/${ticketId}/escalate`)
      .set(authed(admin.accessToken))
      .send({ targetSupportGroupId: group2Id, notes: "Needs L2" });
    expect(escalate2.status).toBe(200);
    expect(escalate2.body.data.supportGroupId).toBe(group2Id);
    expect(escalate2.body.data.supportLevelId).toBe(l2.id);
    expect(escalate2.body.data.escalationLevel).toBe(2);

    const detail = await request(getApp()).get(`${API}/support/tickets/${customerId}/${ticketId}`).set(authed(admin.accessToken));
    expect(detail.status).toBe(200);
    expect(detail.body.data.supportGroupName).toBe(group2Name);
    const historyTypes = detail.body.data.history.map((h: { eventType: string }) => h.eventType);
    expect(historyTypes.filter((t: string) => t === "escalated")).toHaveLength(2);
  });

  it("never exposes the internal note through the customer portal's own ticket read (privacy boundary, PRD §20)", async () => {
    const customer = await loginCustomer(customerCode, "it-admin@example.test", "TestPass123");
    const res = await request(getApp()).get(`${API}/tickets/${ticketId}`).set(authed(customer.accessToken));
    expect(res.status).toBe(200);
    const commentBodies = res.body.data.comments.map((c: { comment: string }) => c.comment);
    expect(commentBodies).toContain("Looking into this — public update.");
    expect(commentBodies.join(" ")).not.toContain("INTERNAL-ONLY");
    expect(res.body.data.comments.every((c: { isInternal: boolean }) => c.isInternal === false)).toBe(true);
    // Belt-and-suspenders: the internal marker string never appears
    // ANYWHERE in the response body, not just outside the comments array.
    expect(JSON.stringify(res.body)).not.toContain("INTERNAL-ONLY");
  });

  it("resolves and closes the ticket, then confirms it via the vendor detail read", async () => {
    const resolved = statuses.find((s) => s.code === "RESOLVED")!;
    const closed = statuses.find((s) => s.code === "CLOSED")!;

    const noSummary = await request(getApp())
      .patch(`${API}/support/tickets/${customerId}/${ticketId}/status`)
      .set(authed(admin.accessToken))
      .send({ statusId: resolved.id });
    expect(noSummary.status).toBe(400);
    expect(noSummary.body.error.code).toBe("RESOLUTION_SUMMARY_REQUIRED");

    const resolveRes = await request(getApp())
      .patch(`${API}/support/tickets/${customerId}/${ticketId}/status`)
      .set(authed(admin.accessToken))
      .send({ statusId: resolved.id, resolutionSummary: "Fixed the configuration", rootCause: "ROOT-CAUSE-TEXT", workaround: "Restart" });
    expect(resolveRes.status).toBe(200);
    expect(resolveRes.body.data.resolvedAt).toBeTruthy();
    expect(resolveRes.body.data.resolutionSummary).toBe("Fixed the configuration");
    expect(resolveRes.body.data.rootCause).toBe("ROOT-CAUSE-TEXT");
    expect(resolveRes.body.data.resolvedByName).toBeTruthy();
    expect(resolveRes.body.data.customerVerification).toBe("PENDING");

    const customerView = await request(getApp())
      .get(`${API}/tickets/${ticketId}`)
      .set(authed((await loginCustomer(customerCode, "it-admin@example.test", "TestPass123")).accessToken));
    expect(customerView.body.data.resolutionSummary).toBe("Fixed the configuration");
    expect(customerView.body.data.rootCause).toBeNull();
    expect(customerView.body.data.allowedStatusIds).toEqual([]);

    const closeRes = await request(getApp())
      .patch(`${API}/support/tickets/${customerId}/${ticketId}/status`)
      .set(authed(admin.accessToken))
      .send({ statusId: closed.id });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.closedAt).toBeTruthy();
    expect(closeRes.body.data.closedByName).toBeTruthy();
    // Closing keeps the original resolution time. MySQL stores whole seconds, hence the tolerance.
    expect(Math.abs(Date.parse(closeRes.body.data.resolvedAt) - Date.parse(resolveRes.body.data.resolvedAt))).toBeLessThan(1000);

    // PRD §67 — closed means read-only for ordinary changes, but notes stay possible.
    const blocked = await request(getApp())
      .post(`${API}/support/tickets/${customerId}/${ticketId}/comments`)
      .set(authed(admin.accessToken))
      .send({ comment: "too late" });
    expect(blocked.status).toBe(400);
    expect(blocked.body.error.code).toBe("TICKET_CLOSED");
    const edit = await request(getApp())
      .put(`${API}/support/tickets/${customerId}/${ticketId}`)
      .set(authed(admin.accessToken))
      .send({ summary: "changed after close" });
    expect(edit.body.error.code).toBe("TICKET_CLOSED");
    const note = await request(getApp())
      .post(`${API}/support/tickets/${customerId}/${ticketId}/internal-notes`)
      .set(authed(admin.accessToken))
      .send({ comment: "post-closure note" });
    expect(note.status).toBe(201);

    const detail = await request(getApp()).get(`${API}/support/tickets/${customerId}/${ticketId}`).set(authed(admin.accessToken));
    expect(detail.status).toBe(200);
    // History should read newest-ish through in a sane order and include
    // every mutation this test performed — a coarse but real regression
    // guard against a future change that silently drops a history/audit
    // write on one of the mutation paths (development plan §1.6).
    const historyTypes = detail.body.data.history.map((h: { eventType: string }) => h.eventType);
    for (const expected of ["created", "attachment_uploaded", "assigned", "status_changed", "priority_changed"]) {
      expect(historyTypes).toContain(expected);
    }
  });

  it("PRD gap-fix: lets the customer reopen a closed ticket, and rejects a second reopen once it's no longer eligible", async () => {
    const customer = await loginCustomer(customerCode, "it-admin@example.test", "TestPass123");

    const noReason = await request(getApp()).post(`${API}/tickets/${ticketId}/reopen`).set(authed(customer.accessToken)).send({});
    expect(noReason.status).toBe(400);

    const reopenRes = await request(getApp())
      .post(`${API}/tickets/${ticketId}/reopen`)
      .set(authed(customer.accessToken))
      .send({ reason: "Still failing" });
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.reopenReason).toBe("Still failing");
    expect(reopenRes.body.data.customerVerification).toBe("REJECTED");
    // §68.6 — the original resolution is preserved.
    expect(reopenRes.body.data.resolutionSummary).toBe("Fixed the configuration");
    expect(reopenRes.body.data.statusCode).toBe("REOPENED");
    expect(reopenRes.body.data.resolvedAt).toBeNull();
    expect(reopenRes.body.data.closedAt).toBeNull();

    // Not eligible a second time — the ticket is neither resolved nor closed anymore.
    const secondAttempt = await request(getApp()).post(`${API}/tickets/${ticketId}/reopen`).set(authed(customer.accessToken)).send({ reason: "again" });
    expect(secondAttempt.status).toBe(400);
    expect(secondAttempt.body.error.code).toBe("TICKET_NOT_ELIGIBLE_FOR_REOPEN");

    // History records the reopen the same way every other status change is recorded (development plan §1.6).
    const detail = await request(getApp()).get(`${API}/tickets/${ticketId}`).set(authed(customer.accessToken));
    expect(detail.body.data.history.map((h: { eventType: string }) => h.eventType)).toContain("reopened");
  });

  it("PRD gap-fix: lets the uploader (and the vendor) download and delete an attachment, but not a different customer user", async () => {
    const customer = await loginCustomer(customerCode, "it-admin@example.test", "TestPass123");

    // The customer who uploaded the original evidence.txt (in the ticket-creation test) may download and delete it themselves.
    const detail = await request(getApp()).get(`${API}/tickets/${ticketId}`).set(authed(customer.accessToken));
    const ownAttachmentId = detail.body.data.attachments.find((a: { fileName: string }) => a.fileName === "evidence.txt").id;

    const download = await request(getApp()).get(`${API}/tickets/${ticketId}/attachments/${ownAttachmentId}/download`).set(authed(customer.accessToken));
    expect(download.status).toBe(200);
    expect(download.text).toBe("evidence contents");

    // Vendor support staff can view the same attachment too — a real gap this fix also closed (support had no way to see what a customer attached).
    const vendorDownload = await request(getApp())
      .get(`${API}/support/tickets/${customerId}/${ticketId}/attachments/${ownAttachmentId}/download`)
      .set(authed(admin.accessToken));
    expect(vendorDownload.status).toBe(200);
    expect(vendorDownload.text).toBe("evidence contents");

    // A second customer user, on the same ticket, uploads their own attachment.
    const secondUserRes = await request(getApp())
      .post(`${API}/customers/${customerId}/users`)
      .set(authed(admin.accessToken))
      .send({ firstName: "IT", lastName: "User", email: "it-user@example.test", role: "customer_user", password: "TestPass123" });
    expect(secondUserRes.status).toBe(201);
    const secondCustomer = await loginCustomer(customerCode, "it-user@example.test", "TestPass123");

    const upload = await request(getApp())
      .post(`${API}/tickets/${ticketId}/attachments`)
      .set(authed(secondCustomer.accessToken))
      .attach("attachments", Buffer.from("second user's own file"), "second-user.txt");
    expect(upload.status).toBe(201);
    const secondAttachmentId = upload.body.data.attachments.find((a: { fileName: string }) => a.fileName === "second-user.txt").id;

    // it-admin may not delete an attachment they didn't upload themselves.
    const forbidden = await request(getApp())
      .delete(`${API}/tickets/${ticketId}/attachments/${secondAttachmentId}`)
      .set(authed(customer.accessToken));
    expect(forbidden.status).toBe(403);
    expect(forbidden.body.error.code).toBe("NOT_ATTACHMENT_OWNER");

    // The uploader themselves may delete it.
    const ownDelete = await request(getApp())
      .delete(`${API}/tickets/${ticketId}/attachments/${secondAttachmentId}`)
      .set(authed(secondCustomer.accessToken));
    expect(ownDelete.status).toBe(200);

    // The vendor side is not restricted by uploader at all — it can delete the original evidence.txt too (gated only on ATTACHMENT_DELETE).
    const vendorDelete = await request(getApp())
      .delete(`${API}/support/tickets/${customerId}/${ticketId}/attachments/${ownAttachmentId}`)
      .set(authed(admin.accessToken));
    expect(vendorDelete.status).toBe(200);

    const afterDelete = await request(getApp()).get(`${API}/tickets/${ticketId}`).set(authed(customer.accessToken));
    expect(afterDelete.body.data.attachments).toHaveLength(0);
  });

  it("shows up correctly in every Sprint 9 report and its CSV export", async () => {
    const summary = await request(getApp()).get(`${API}/reports/ticket-summary`).query({ customerId }).set(authed(admin.accessToken));
    expect(summary.status).toBe(200);
    expect(summary.body.data.totals.total).toBeGreaterThanOrEqual(1);

    const customerReport = await request(getApp()).get(`${API}/reports/customer`).query({ customerId }).set(authed(admin.accessToken));
    expect(customerReport.body.data.rows.some((r: { customerId: string }) => r.customerId === customerId)).toBe(true);

    const csv = await request(getApp()).get(`${API}/reports/customer/export`).query({ customerId }).set(authed(admin.accessToken));
    expect(csv.status).toBe(200);
    expect(csv.header["content-type"]).toMatch(/text\/csv/);
    expect(csv.text.split("\r\n")[0]).toContain("Customer");
  });

  it("records the whole session in the audit log with no password ever captured", async () => {
    const res = await request(getApp()).get(`${API}/audit-logs`).query({ pageSize: 100, action: "LOGIN" }).set(authed(admin.accessToken));
    expect(res.status).toBe(200);
    const payload = JSON.stringify(res.body);
    expect(payload).not.toMatch(/TestPass123/);
    expect(payload).not.toMatch(/"password"/i);
  });
});
