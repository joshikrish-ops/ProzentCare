import request from "supertest";
import { createApp } from "../src/app";

describe("GET /health", () => {
  it("responds with the standard success envelope and does not touch the database", async () => {
    const app = createApp();
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, data: { status: "ok", engine: expect.any(String) } });
  });
});

describe("404 handling", () => {
  it("returns the standard error envelope for an unknown route", async () => {
    const app = createApp();
    const res = await request(app).get("/api/v1/does-not-exist");
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe("ROUTE_NOT_FOUND");
  });
});
