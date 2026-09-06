import { createApp } from "./app";
import { AppDataSource } from "./database/data-source";
import { env } from "./config/env";
import { logger } from "./config/logger";

async function main() {
  await AppDataSource.initialize();
  logger.info(`Master store connected (${env.DB_ENGINE})`);

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info(`ProzentCare backend listening on port ${env.PORT} (${env.NODE_ENV})`);
    logger.info(`API docs: http://localhost:${env.PORT}${env.API_BASE_PATH}/docs`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`${signal} received, shutting down gracefully`);
    server.close(async () => {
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
