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
 * Read directly off `process.env` rather than through the schema below,
 * since this decides one of that schema's own defaults. Only used to pick
 * environment-appropriate *defaults* — an explicit `RATE_LIMIT_MAX` in
 * `.env` always wins regardless of this, since a zod `.default()` only
 * applies when the field is absent.
 */
const nodeEnvForDefaults = process.env.NODE_ENV ?? "development";

/**
 * A single developer's browser easily exceeds a production-sized budget:
 * the notification bell alone polls every 30s, and React's dev-mode
 * double-invoked effects plus a few open tabs multiply every other fetch
 * on top of that. 100 requests / 15 min (the production-appropriate
 * figure) was being exhausted well inside the window and surfacing as
 * unexplained 429s with no code bug behind them. Outside production, default
 * an order of magnitude higher so local dev and CI don't need to touch
 * `.env` to avoid tripping over this.
 */
const defaultRateLimitMax = nodeEnvForDefaults === "production" ? 100 : 1000;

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
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(defaultRateLimitMax),
  LOGIN_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
  // PRD gap-fix (§7 "Account lock after repeated failures") — a per-account
  // counter (auth.service.ts/customerAuth.service.ts), distinct from
  // LOGIN_RATE_LIMIT_MAX's per-IP rate limiting above: rate limiting slows
  // down a brute-force script, this actually locks the targeted account.
  FAILED_LOGIN_LOCK_THRESHOLD: z.coerce.number().int().positive().default(5),

  LOG_LEVEL: z.enum(["error", "warn", "info", "http", "debug"]).default("info"),

  // --- Ticket attachments (Sprint 5, PRD §23) -----------------------------
  // Local disk behind utils/storage.ts's StorageProvider interface — see
  // that file's doc comment for why business logic never touches this path
  // directly. Relative paths resolve against the backend process's cwd.
  UPLOAD_DIR: z.string().default("uploads"),
  MAX_ATTACHMENT_SIZE_MB: z.coerce.number().int().positive().default(10),

  // Consumed only by `npm run seed` — creates the first login so the app
  // isn't unreachable after a fresh install. Change the password immediately
  // in any shared environment; the seed script logs a warning if these are
  // left at their defaults in production.
  SEED_SUPER_ADMIN_EMAIL: z.string().email().default("admin@prozentcare.local"),
  SEED_SUPER_ADMIN_PASSWORD: z.string().min(8).default("ChangeMe123!"),

  // --- Email / Notifications (Sprint 8, PRD §27/§28) ----------------------
  // Two independent SMTP configurations, not one: "vendor" mail (assignment/
  // reopen notices to support Users) and "customer" mail (created/resolved/
  // closed notices to TenantUsers) are addressed to two different
  // audiences, and PRD Phase 5 (§4 of the development plan's future-phase
  // table) already anticipates per-channel adapters — a white-labeled
  // customer-facing "From" address (a different domain/display name per
  // deployment) is a real, foreseeable need this app's own multi-tenant
  // pitch doesn't rule out, while the vendor-facing address never needs to
  // change per customer. Both default to "unset", which
  // notifications/email.service.ts treats as "log, don't send" — every
  // sandbox and CI run works with zero SMTP configuration; only a real
  // deployment that wants mail delivered needs to set these.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: booleanString(false),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_TLS_REJECT_UNAUTHORIZED: booleanString(true),
  SMTP_FROM_EMAIL: z.string().email().default("no-reply@prozentcare.local"),
  SMTP_FROM_NAME: z.string().default("ProzentServe"),
  // PRD §74 — connection timeout and retry policy.
  SMTP_CONNECTION_TIMEOUT_MS: z.coerce.number().int().positive().default(10_000),
  EMAIL_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(5),
  EMAIL_RETRY_BASE_SECONDS: z.coerce.number().int().positive().default(60),
  EMAIL_WORKER_INTERVAL_MS: z.coerce.number().int().positive().default(60_000),

  // Falls back to the SMTP_* block above when unset, so a deployment that
  // only needs one mailbox (the common case — this project's own sandbox
  // included) can configure SMTP_* alone and never touch these.
  CUSTOMER_SMTP_HOST: z.string().optional(),
  CUSTOMER_SMTP_PORT: z.coerce.number().int().positive().optional(),
  CUSTOMER_SMTP_SECURE: z.enum(["true", "false"]).optional(),
  CUSTOMER_SMTP_USER: z.string().optional(),
  CUSTOMER_SMTP_PASSWORD: z.string().optional(),
  CUSTOMER_SMTP_TLS_REJECT_UNAUTHORIZED: z.enum(["true", "false"]).optional(),
  CUSTOMER_SMTP_FROM_EMAIL: z.string().email().optional(),
  CUSTOMER_SMTP_FROM_NAME: z.string().optional(),

  // --- SLA Worker (Sprint 22, development plan §1.3) -----------------------
  // In-process `setInterval` worker (no BullMQ/Redis dependency in this
  // stack — see sla-worker.ts's own doc comment). `SLA_WORKER_ENABLED`
  // exists so a horizontally-scaled deployment can run it on exactly one
  // designated instance and disable it everywhere else, rather than every
  // instance double-evaluating (and double-notifying on) the same due SLA
  // instances.
  SLA_WORKER_ENABLED: booleanString(true),
  SLA_WORKER_INTERVAL_MS: z.coerce.number().int().positive().default(60_000),

  // --- Automatic Escalation (Sprint 25, development plan §2) --------------
  // "Max-level enforcement" has no PRD-specified formula — `EscalationRule`
  // has no per-rule cap, and tying it to a specific `SupportLevel.level`
  // ordinal would assume a rule always escalates strictly upward, which
  // isn't required (see `SupportGroup`'s own doc comment — a group's level
  // is whatever its own tier is, not necessarily "one above" the ticket's
  // current one). A flat, portable, application-level cap on
  // `Ticket.escalationLevel` is this sprint's documented judgment call,
  // same "approximation via a hand-tuned constant" shape as Sprint 23's
  // `SLA_AT_RISK_LEAD_MINUTES` — cheap, engine-agnostic, and revisitable
  // without a migration if a real deployment needs a different default.
  // Manual escalation (Sprint 24) is deliberately exempt — this only gates
  // the SLA-worker-driven automatic path.
  ESCALATION_MAX_AUTO_LEVEL: z.coerce.number().int().positive().default(5),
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
