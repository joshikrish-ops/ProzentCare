import routes from "../../src/routes";
import { buildSwaggerSpec } from "../../src/config/swagger";
import { discoverRoutes } from "../../src/config/openapi";

describe("PRD §79 API documentation", () => {
  const spec = buildSwaggerSpec(routes);

  it("documents every registered endpoint", () => {
    const registered = discoverRoutes(routes);
    expect(registered.length).toBeGreaterThan(140);
    for (const route of registered) {
      const url = route.path.replace(/:([A-Za-z0-9_]+)/g, "{$1}");
      expect(spec.paths[url]?.[route.method]).toBeDefined();
    }
  });

  it("records authentication, permission and request body from the route's middleware", () => {
    const status = spec.paths["/support/tickets/{customerId}/{ticketId}/status"].patch as { security: unknown; description: string; requestBody: { content: Record<string, { schema: { required: string[]; properties: Record<string, unknown> } }> } };
    expect(status.security).toEqual([{ bearerAuth: [] }]);
    expect(status.description).toContain("TICKET_RESOLVE");
    expect(status.requestBody.content["application/json"].schema.required).toEqual(["statusId"]);
    expect(Object.keys(spec.paths)).toContain("/applications/{applicationId}/modules");
  });
});
