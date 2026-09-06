import swaggerJsdoc from "swagger-jsdoc";
import { env } from "./env";

export const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: "3.0.3",
    info: {
      title: "ProzentCare API",
      version: "0.1.0",
      description: "Phase 1 — Sprint 1 (Foundation) + Sprint 2 (Auth & RBAC).",
    },
    servers: [{ url: env.API_BASE_PATH }],
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      },
    },
  },
  apis: ["src/modules/**/*.routes.ts"],
});
