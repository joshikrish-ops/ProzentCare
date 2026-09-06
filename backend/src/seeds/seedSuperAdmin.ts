import { AppDataSource } from "../database/data-source";
import { Role } from "../entities/master/Role";
import { User } from "../entities/master/User";
import { hashPassword } from "../utils/password";
import { env } from "../config/env";
import { logger } from "../config/logger";

/** Ensures at least one login exists after a fresh install. Idempotent — does nothing if any Super Administrator already exists. */
export async function seedSuperAdmin(): Promise<void> {
  const roleRepo = AppDataSource.getRepository(Role);
  const userRepo = AppDataSource.getRepository(User);

  const superAdminRole = await roleRepo.findOneBy({ name: "Super Administrator" });
  if (!superAdminRole) {
    logger.warn('Cannot seed a Super Administrator user: role "Super Administrator" does not exist yet.');
    return;
  }

  const existing = await userRepo.findOneBy({ role: { id: superAdminRole.id } });
  if (existing) {
    logger.info("A Super Administrator user already exists — skipping seed");
    return;
  }

  if (env.NODE_ENV === "production" && env.SEED_SUPER_ADMIN_PASSWORD === "ChangeMe123!") {
    logger.warn(
      "SEED_SUPER_ADMIN_PASSWORD is still the default in a production environment. " +
        "Set a real value before seeding, or change the password immediately after first login.",
    );
  }

  await userRepo.save(
    userRepo.create({
      firstName: "Super",
      lastName: "Administrator",
      email: env.SEED_SUPER_ADMIN_EMAIL,
      role: superAdminRole,
      passwordHash: await hashPassword(env.SEED_SUPER_ADMIN_PASSWORD),
      status: "active",
    }),
  );

  logger.info(`Seeded initial Super Administrator user: ${env.SEED_SUPER_ADMIN_EMAIL}`);
}
