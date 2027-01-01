import swaggerJsdoc from "swagger-jsdoc";
import type { Router } from "express";
import { buildPaths } from "./openapi";
import { env } from "./env";

const annotated = swaggerJsdoc({
  definition: {
    openapi: "3.0.3",
    info: {
      title: "ProzentServe API",
      version: "0.1.0",
      description: "ProzentCare support and ticket management API.",
    },
    servers: [{ url: env.API_BASE_PATH }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      },
    },
  },
  apis: ["src/modules/**/*.routes.ts"],
}) as { paths?: Record<string, Record<string, object>>; components?: Record<string, object> };

/** Every registered route (generated), with hand-written annotations taking precedence. */
export function buildSwaggerSpec(router: Router) {
  const paths = buildPaths(router) as Record<string, Record<string, object>>;
  for (const [path, operations] of Object.entries(annotated.paths ?? {})) {
    paths[path] = { ...paths[path], ...operations };
  }
  return {
    ...annotated,
    paths,
    components: {
      ...annotated.components,
      schemas: {
        Success: { type: "object", properties: { success: { type: "boolean" }, data: {} } },
        Error: {
          type: "object",
          properties: {
            success: { type: "boolean" },
            error: { type: "object", properties: { code: { type: "string" }, category: { type: "string" }, message: { type: "string" } } },
          },
        },
      },
    },
  };
}
