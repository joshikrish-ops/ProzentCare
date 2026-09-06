import "dotenv/config";
import { z } from "zod";

/**
 * `z.coerce.boolean()` is a trap for env vars: it does `Boolean(value)`
 * under the hood, and `Boolean("false")` is `true` — any non-empty string
 * coerces to `true`. `DB_SSL=false` in `.env` was silently read as `true`
 * this way, which produced a genuinely confusing mysql2
 * `HANDSHAKE_NO_SSL_SUPPORT` error with no hint the cause was env parsing.
 * This parses the literal strings instead.
 */
const booleanString = (defaultValue: boolean) =>
  z
    .enum(["true", "false"])
    .default(defaultValue ? "true" : "false")
    .transform((v) => v === "true");

/**
 * Single source of truth for environment configuration.
 *
 * Fails fast on boot if anything required is missing/malformed, rather than
 * surfacing a confusing runtime error later (e.g. TypeORM connecting with an
 * undefined password). This is deliberately engine-agnostic at this layer —
 * `DB_ENGINE` is the only thing that decides which driver options apply,
 * everything downstream (entities, repositories, migrations) is identical
 * regardless of the value picked here. See §1.9 of the development plan.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  API_BASE_PATH: z.string().default("/api/v1"),

  DB_ENGINE: z.enum(["postgres", "mysql", "mssql"]),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive(),
  DB_USERNAME: z.string().min(1),
  DB_PASSWORD: z.string().default(""),
  DB_DATABASE: z.string().min(1),
  DB_SSL: booleanString(false),

  MSSQL_ENCRYPT: booleanString(false),
  MSSQL_TRUST_SERVER_CERTIFICATE: booleanString(true),

  JWT_ACCESS_SECRET: z.string().min(16, "JWT_ACCESS_SECRET must be at least 16 characters"),
  JWT_REFRESH_SECRET: z.string().min(16, "JWT_REFRESH_SECRET must be at least 16 characters"),
  JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
  JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
  BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),

  CORS_ORIGIN: z.string().default("http://localhost:5173"),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900_000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),

  LOG_LEVEL: z.enum(["error", "warn", "info", "http", "debug"]).default("info"),

  // Consumed only by `npm run seed` — creates the first login so the app
  // isn't unreachable after a fresh install. Change the password immediately
  // in any shared environment; the seed script logs a warning if these are
  // left at their defaults in production.
  SEED_SUPER_ADMIN_EMAIL: z.string().email().default("admin@prozentcare.local"),
  SEED_SUPER_ADMIN_PASSWORD: z.string().min(8).default("ChangeMe123!"),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  // Intentionally not routed through the winston logger: config hasn't been
  // validated yet, so we can't trust anything downstream to be wired up.
  // eslint-disable-next-line no-console
  console.error("Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
export type Env = typeof env;
