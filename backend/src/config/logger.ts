import winston from "winston";
import { env } from "./env";
import { currentRequestFields } from "./requestContext";

/**
 * PRD §50 requires "no sensitive data in logs". This is enforced by
 * convention, not magic: never pass `password`, `passwordHash`, raw tokens,
 * or `Authorization` header values into a log call. `redactKeys` below
 * gives every call site a cheap safety net for accidental object dumps.
 */
const SENSITIVE_KEYS = new Set([
  "password",
  "passwordHash",
  "password_hash",
  "token",
  "accessToken",
  "refreshToken",
  "authorization",
  "smtpPassword",
  "secret",
]);

function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        k,
        SENSITIVE_KEYS.has(k) ? "[REDACTED]" : redact(v),
      ]),
    );
  }
  return value;
}

/**
 * Mutates `info` in place rather than returning a rebuilt object — winston
 * attaches internal, non-enumerable `Symbol.for('level')`/`Symbol.for(
 * 'message')` properties to the info object that `colorize()` and other
 * downstream formats depend on. Spreading `info` into a fresh object drops
 * those symbols and breaks colorize() with an opaque error; mutating the
 * existing object keeps them intact.
 */
const redactFormat = winston.format((info) => {
  for (const key of Object.keys(info)) {
    if (key === "level" || key === "message" || key === "timestamp") continue;
    info[key] = redact(info[key]);
  }
  return info;
});

const correlationFormat = winston.format((info) => {
  for (const [key, value] of Object.entries(currentRequestFields())) info[key] ??= value;
  return info;
});

export const logger = winston.createLogger({
  level: env.LOG_LEVEL,
  format: winston.format.combine(
    winston.format.timestamp(),
    correlationFormat(),
    redactFormat(),
    env.NODE_ENV === "production" ? winston.format.json() : winston.format.combine(winston.format.colorize(), winston.format.simple()),
  ),
  transports: [new winston.transports.Console()],
});
