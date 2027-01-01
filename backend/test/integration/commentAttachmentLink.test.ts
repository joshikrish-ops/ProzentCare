import request from "supertest";
import { API, AuthedVendor, authed, closeDb, getApp, initDb, loginCustomer, loginSuperAdmin, unique } from "./helpers";

/**
 * Sprint 28 (found while diagnosing a live MSSQL migration failure) —
 * `migrations/tenant/1700000001100-AddCommentAttachmentLink.ts`'s FK
 * (`ticket_attachments.comment_id -> ticket_comments.id`) could never
 * actually be created against the project's real MSSQL server: `tickets`
 * already reaches `ticket_attachments` two ways (directly, and via
 * `ticket_comments`), and SQL Server refuses a second cascading path to the
 * same descendant table ("multiple cascade paths", error 1785) — something
 * Postgres and MySQL simply allow, which is why this was never caught by
 * this project's Postgres/MySQL-only sandbox regression passes across
 * Sprints 12–27. Fixed via `crossCascadeOnDelete()` (migration-utils.ts):
 * the FK is `NO ACTION` on MSSQL, and `tickets.service.ts`'s `deleteComment`
 * now nulls out any linked attachment explicitly in application code so the
 * actual behavior — a comment's attachment survives as a plain ticket-level
 * attachment once the comment is deleted — is identical on all three
 * engines regardless of which one enforces it at the DB layer.
 *
 * This is also the first regression test this specific behavior has ever
 * had (a real, if narrow, coverage gap since Sprint 12) — it exercises the
 * whole path end-to-end on whichever engine `backend/.env` points at.
 */
describe("Sprint 28: comment-linked attachment survives comment deletion", () => {
  let admin: AuthedVendor;
  let customerId: string;
  let customerCode: string;

  beforeAll(async () => {
    await initDb();
    admin = await loginSuperAdmin();

    customerCode = unique("S28CAL");
    const customerRes = await request(getApp())
      .post(`${API}/customers`)
      .set(authed(admin.accessToken))
      .send({ name: `Sprint 28 comment-attachment ${customerCode}`, code: customerCode, email: `${customerCode.toLowerCase()}@example.test` });
    expect(customerRes.status).toBe(201);
    customerId = customerRes.body.data.id;

    const tenantUserRes = await request(getApp())
      .post(`${API}/customers/${customerId}/users`)
      .set(authed(admin.accessToken))
      .send({ firstName: "Comment", lastName: "Link", email: "comment-link@example.test", role: "customer_admin", password: "TestPass123" });
    expect(tenantUserRes.status).toBe(201);
  });

  afterAll(async () => {
    await request(getApp()).patch(`${API}/customers/${customerId}/status`).set(authed(admin.accessToken)).send({ status: "inactive" });
    await closeDb();
  });

  it("nulls a linked attachment's comment_id (rather than deleting the file) when its comment is deleted", async () => {
    const customer = await loginCustomer(customerCode, "comment-link@example.test", "TestPass123");

    const [apps, types, priorities, severities] = await Promise.all([
      request(getApp()).get(`${API}/applications?pageSize=100`).set(authed(admin.accessToken)),
      request(getApp()).get(`${API}/config/ticket-types?pageSize=100`).set(authed(admin.accessToken)),
      request(getApp()).get(`${API}/config/priorities?pageSize=100`).set(authed(admin.accessToken)),
      request(getApp()).get(`${API}/config/severities?pageSize=100`).set(authed(admin.accessToken)),
    ]);

    const ticketRes = await request(getApp())
      .post(`${API}/tickets`)
      .set(authed(customer.accessToken))
      .field("applicationId", apps.body.data.items[0].id)
      .field("ticketTypeId", types.body.data.items[0].id)
      .field("priorityId", priorities.body.data.items[0].id)
      .field("severityId", severities.body.data.items[0].id)
      .field("summary", "Comment-attachment link probe")
      .field("description", "Verifies the comment-delete/attachment-link portability fix.");
    expect(ticketRes.status).toBe(201);
    const ticketId = ticketRes.body.data.id;

    const commentRes = await request(getApp())
      .post(`${API}/tickets/${ticketId}/comments`)
      .set(authed(customer.accessToken))
      .send({ comment: "A comment with a file attached alongside it." });
    expect(commentRes.status).toBe(201);
    const commentId = commentRes.body.data.id;

    const uploadRes = await request(getApp())
      .post(`${API}/tickets/${ticketId}/attachments`)
      .set(authed(customer.accessToken))
      .field("commentId", commentId)
      .attach("attachments", Buffer.from("comment-linked file contents"), "comment-linked.txt");
    expect(uploadRes.status).toBe(201);
    const attachment = uploadRes.body.data.attachments.find((a: { fileName: string }) => a.fileName === "comment-linked.txt");
    expect(attachment.commentId).toBe(commentId);
    const attachmentId = attachment.id;

    const deleteRes = await request(getApp())
      .delete(`${API}/tickets/${ticketId}/comments/${commentId}`)
      .set(authed(customer.accessToken));
    expect(deleteRes.status).toBe(200);

    const afterDelete = await request(getApp()).get(`${API}/tickets/${ticketId}/attachments`).set(authed(customer.accessToken));
    const survivingAttachment = afterDelete.body.data.find((a: { id: string }) => a.id === attachmentId);
    expect(survivingAttachment).toBeDefined();
    expect(survivingAttachment.commentId).toBeNull();

    const commentsAfterDelete = await request(getApp()).get(`${API}/tickets/${ticketId}`).set(authed(customer.accessToken));
    expect(commentsAfterDelete.body.data.comments.some((c: { id: string }) => c.id === commentId)).toBe(false);
  });
});
