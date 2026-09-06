import "reflect-metadata";
import { DataSource, DataSourceOptions } from "typeorm";
import { env } from "../config/env";
import { Role } from "../entities/master/Role";
import { Permission } from "../entities/master/Permission";
import { RolePermission } from "../entities/master/RolePermission";
import { User } from "../entities/master/User";
import { SeedTombstone } from "../entities/master/SeedTombstone";

/**
 * The master store — customer registry, applications/modules, global
 * reference data, and vendor-side users/roles/permissions (development plan
 * §1.1). Everything below `entities` and `migrations` must stay portable
 * across all three engines (§1.9): no engine-specific column types in the
 * entities, no stored procedures/triggers in the migrations. Only this
 * connection-options block is allowed to know which engine is in use.
 */
const masterEntities = [Role, Permission, RolePermission, User, SeedTombstone];

function buildConnectionOptions(): DataSourceOptions {
  const common = {
    host: env.DB_HOST,
    port: env.DB_PORT,
    username: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE,
    entities: masterEntities,
    migrations: [__dirname + "/migrations/master/*.{ts,js}"],
    // Never true outside a throwaway local sandbox: entity-driven schema
    // sync behaves subtly differently per engine (see UuidEntity.ts for why
    // that matters), and a real Definition-of-Done requires an explicit,
    // reviewed migration for every schema change anyway.
    synchronize: false,
    logging: (env.NODE_ENV === "development" ? ["error", "warn"] : ["error"]) as ("error" | "warn")[],
  };

  switch (env.DB_ENGINE) {
    case "postgres":
      return {
        type: "postgres",
        ...common,
        ssl: env.DB_SSL ? { rejectUnauthorized: false } : false,
      };
    case "mysql":
      // Deliberately omit `ssl` entirely rather than set it to `undefined`
      // when DB_SSL is false — mysql2 negotiates SSL differently depending
      // on whether the key is present at all vs. present-but-undefined,
      // and a local/dev server without SSL configured rejects the
      // handshake if the key is present in any form (HANDSHAKE_NO_SSL_SUPPORT).
      return {
        type: "mysql",
        ...common,
        ...(env.DB_SSL ? { ssl: { rejectUnauthorized: false } } : {}),
      };
    case "mssql":
      return {
        type: "mssql",
        ...common,
        options: {
          encrypt: env.MSSQL_ENCRYPT,
          trustServerCertificate: env.MSSQL_TRUST_SERVER_CERTIFICATE,
        },
      };
    default: {
      const _exhaustive: never = env.DB_ENGINE;
      throw new Error(`Unsupported DB_ENGINE: ${_exhaustive}`);
    }
  }
}

export const AppDataSource = new DataSource(buildConnectionOptions());
