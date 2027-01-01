import "dotenv/config";
import { AppDataSource } from "../database/data-source";
import { Role } from "../entities/master/Role";
import { User } from "../entities/master/User";
import { RolePermission } from "../entities/master/RolePermission";
import { env } from "../config/env";

/**
 * Read-only diagnostic — makes no changes. Prints exactly what the running
 * app would see for the seeded Super Administrator: which role row the
 * login user actually points at, and which permissions that specific role
 * row (by id, not just by name) currently has. Also flags duplicate role
 * rows sharing the same name, since `findOne({ where: { name } })` only
 * ever touches the first match Postgres/MySQL/MSSQL happens to return —
 * a second, permission-less "Super Administrator" row would make a
 * name-based repair silently miss the one actually in use.
 *
 * Usage: npx ts-node --transpile-only src/scripts/diagnosePermissions.ts
 */
async function main(): Promise<void> {
  console.log("--- Connection ---");
  console.log({ DB_ENGINE: env.DB_ENGINE, DB_HOST: env.DB_HOST, DB_PORT: env.DB_PORT, DB_DATABASE: env.DB_DATABASE });

  await AppDataSource.initialize();
  console.log("Connected OK.\n");

  const roleRepo = AppDataSource.getRepository(Role);
  const userRepo = AppDataSource.getRepository(User);
  const rolePermissionRepo = AppDataSource.getRepository(RolePermission);

  console.log("--- Roles named 'Super Administrator' ---");
  const roles = await roleRepo.find({ where: { name: "Super Administrator" } });
  if (roles.length === 0) {
    console.log("NONE FOUND — the role does not exist at all.");
  } else if (roles.length > 1) {
    console.log(`WARNING: ${roles.length} rows share this name — this is very likely the bug.`);
  }
  for (const role of roles) {
    console.log(`Role id=${role.id}`);
  }

  console.log("\n--- Seeded admin user ---");
  const email = env.SEED_SUPER_ADMIN_EMAIL;
  const user = await userRepo.findOne({ where: { email }, relations: { role: true } });
  if (!user) {
    console.log(`No user found with email ${email}`);
  } else {
    console.log({ id: user.id, email: user.email, status: user.status, roleId: user.role.id, roleName: user.role.name });

    console.log("\n--- Permissions actually granted to THIS user's exact role id ---");
    const grants = await rolePermissionRepo.find({ where: { role: { id: user.role.id } }, relations: { permission: true } });
    const names = grants.map((g) => g.permission.name).sort();
    console.log(`Count: ${names.length}`);
    console.log(names);
    console.log("\nHas CUSTOMER_DELETE:", names.includes("CUSTOMER_DELETE"));
    console.log("Has CUSTOMER_USER_VIEW:", names.includes("CUSTOMER_USER_VIEW"));
  }

  await AppDataSource.destroy();
}

main().catch((err) => {
  console.error("Diagnostic failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
