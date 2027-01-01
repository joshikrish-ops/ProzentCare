import { AppDataSource } from "../database/data-source";
import { seedRolesAndPermissions } from "./seedRolesAndPermissions";
import { seedSuperAdmin } from "./seedSuperAdmin";
import { seedConfigData } from "./seedConfigData";
import { seedSlaDefaults } from "./seedSlaDefaults";
import { ensureDefaultWorkflow } from "../modules/workflow/definition";
import { logger } from "../config/logger";

async function run() {
  await AppDataSource.initialize();
  try {
    await seedRolesAndPermissions();
    await seedSuperAdmin();
    await seedConfigData();
    await seedSlaDefaults();
    await ensureDefaultWorkflow();
    logger.info("Seed complete");
  } finally {
    await AppDataSource.destroy();
  }
}

run().catch((err) => {
  // eslint-disable-next-line no-console
  console.error("Seed failed:", err);
  process.exit(1);
});
