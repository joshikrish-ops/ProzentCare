import { createApp } from "./app";
import { AppDataSource } from "./database/data-source";
import { tenantConnectionManager } from "./database/tenant-connection-manager";
import { env } from "./config/env";
import { logger } from "./config/logger";
import { startEmailRetryWorker, stopEmailRetryWorker } from "./modules/notifications/emailDelivery.service";
import { startWorkflowWorker, stopWorkflowWorker } from "./modules/workflow/worker";
import { startSlaWorker, stopSlaWorker } from "./modules/sla/workers/sla-worker";

async function main() {
  await AppDataSource.initialize();
  logger.info(`Master store connected (${env.DB_ENGINE})`);

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`ProzentServe backend listening on port ${env.PORT} (${env.NODE_ENV})`);
    logger.info(`API docs: http://localhost:${env.PORT}${env.API_BASE_PATH}/docs`);
  });

  // Sprint 22 (SLA Lifecycle, development plan §1.3) — started alongside the
  // Express app, stopped on graceful shutdown below so a `SIGTERM`/`SIGINT`
  // during a tick doesn't race a tenant connection this same shutdown is
  // about to close.
  startSlaWorker();
  startEmailRetryWorker(); // PRD §73 — retries transient email failures.
  startWorkflowWorker(); // Phase 3 — outbox delivery and persisted timers.

  const shutdown = async (signal: string) => {
    logger.info(`${signal} received, shutting down gracefully`);
    stopSlaWorker();
    stopEmailRetryWorker();
    stopWorkflowWorker();
    server.close(async () => {
      await tenantConnectionManager.closeAll();
      await AppDataSource.destroy();
      process.exit(0);
    });
  };

  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Failed to start server:", err);
  process.exit(1);
});
