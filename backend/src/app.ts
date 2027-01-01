import "reflect-metadata";
import express, { Express } from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { buildSwaggerSpec } from "./config/swagger";
import routes from "./routes";
import { errorMiddleware, notFoundMiddleware } from "./middleware/error.middleware";
import { sendSuccess } from "./utils/apiResponse";
import { requestContextMiddleware } from "./middleware/requestContext.middleware";

export function createApp(): Express {
  const app = express();

  // First, so that even a rate-limited or malformed request is traceable (PRD §76).
  app.use(requestContextMiddleware);

  // PRD §50 security requirements.
  app.use(helmet());
  app.use(cors({ origin: env.CORS_ORIGIN, credentials: true }));
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));

  app.use(
    rateLimit({
      windowMs: env.RATE_LIMIT_WINDOW_MS,
      max: env.RATE_LIMIT_MAX,
      standardHeaders: true,
      legacyHeaders: false,
    }),
  );

  app.get("/health", (_req, res) => sendSuccess(res, { status: "ok", engine: env.DB_ENGINE }));

  app.use(`${env.API_BASE_PATH}/docs`, swaggerUi.serve, swaggerUi.setup(buildSwaggerSpec(routes)));
  app.use(env.API_BASE_PATH, routes);

  app.use(notFoundMiddleware);
  app.use(errorMiddleware);

  return app;
}
