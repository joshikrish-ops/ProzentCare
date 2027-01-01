import "dotenv/config";
import { emailService } from "../modules/notifications/email.service";
import { env } from "../config/env";

/**
 * Confirms SMTP credentials actually authenticate — without sending any
 * mail — for both channels (development plan's Sprint 8 note: "email
 * service abstraction"). Useful after editing `.env`'s `SMTP_*`/
 * `CUSTOMER_SMTP_*` block, before trusting a real ticket event to deliver.
 *
 * Usage: npx ts-node --transpile-only src/scripts/verifyEmailConfig.ts
 */
async function main(): Promise<void> {
  console.log(`DB_ENGINE=${env.DB_ENGINE} — checking SMTP configuration...\n`);

  for (const channel of ["vendor", "customer"] as const) {
    const result = await emailService.verify(channel);
    if (!result.configured) {
      console.log(`[${channel}] not configured — SMTP_HOST${channel === "customer" ? "/CUSTOMER_SMTP_HOST" : ""} is unset. Notifications on this channel will be logged, not sent.`);
    } else if (result.ok) {
      console.log(`[${channel}] configured and reachable — SMTP login succeeded.`);
    } else {
      console.log(`[${channel}] configured but FAILED to connect/authenticate: ${result.error}`);
    }
  }
}

main().catch((err) => {
  console.error("verifyEmailConfig failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
