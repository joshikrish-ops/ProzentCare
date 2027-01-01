import { createHash } from "node:crypto";
import { LessThanOrEqual, MoreThan } from "typeorm";
import { AppDataSource } from "../../database/data-source";
import { EmailDelivery } from "../../entities/master/EmailDelivery";
import { env } from "../../config/env";
import { logger } from "../../config/logger";
import { emailService, SendMailInput } from "./email.service";

/** The same message to the same recipient inside this window is one event processed twice (PRD §73). */
const DUPLICATE_WINDOW_MS = 60_000;
const BATCH_SIZE = 50;

/** Exponential backoff: base, 2x base, 4x base, ... */
export function retryDelayMs(attempt: number): number {
  return env.EMAIL_RETRY_BASE_SECONDS * 1000 * 2 ** (attempt - 1);
}

function dedupeKeyFor(input: SendMailInput): string {
  return createHash("sha256").update([input.channel, input.to, input.subject, input.text].join("\u0000")).digest("hex");
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err)).slice(0, 255);

/**
 * One delivery attempt. The attempt is claimed with a conditional update
 * first, so two processes (or a worker tick racing the original send) never
 * send the same row twice.
 */
async function attempt(delivery: EmailDelivery, body: { html: string; text: string }): Promise<void> {
  const repo = AppDataSource.getRepository(EmailDelivery);
  const attemptNumber = delivery.attempts + 1;
  const claim = await repo.update(
    { id: delivery.id, status: "PENDING", attempts: delivery.attempts },
    { attempts: attemptNumber, nextAttemptAt: new Date(Date.now() + retryDelayMs(attemptNumber)) },
  );
  if (!claim.affected) return;

  try {
    await emailService.transmit({ channel: delivery.channel as SendMailInput["channel"], to: delivery.recipient, subject: delivery.subject, ...body });
    await repo.update({ id: delivery.id }, { status: "SENT", sentAt: new Date(), nextAttemptAt: null, lastError: null, bodyHtml: null, bodyText: null });
    logger.info("Email sent", { channel: delivery.channel, to: delivery.recipient, subject: delivery.subject });
  } catch (err) {
    // Sensitive mail keeps no stored body, so it cannot be retried later.
    const retriable = Boolean(delivery.bodyHtml) && attemptNumber < env.EMAIL_MAX_ATTEMPTS;
    await repo.update({ id: delivery.id }, { status: retriable ? "PENDING" : "FAILED", lastError: errorText(err), ...(retriable ? {} : { nextAttemptAt: null }) });
    logger.error("Failed to send email", { channel: delivery.channel, to: delivery.recipient, attempt: attemptNumber, willRetry: retriable, error: errorText(err) });
  }
}

export const emailDeliveryService = {
  /**
   * Records the email and starts sending it without making the caller wait
   * for SMTP (PRD §74). Never throws.
   */
  async enqueue(input: SendMailInput): Promise<void> {
    try {
      const repo = AppDataSource.getRepository(EmailDelivery);
      const dedupeKey = dedupeKeyFor(input);
      const duplicate = await repo.findOne({ where: { dedupeKey, createdAt: MoreThan(new Date(Date.now() - DUPLICATE_WINDOW_MS)) } });
      if (duplicate && duplicate.status !== "FAILED") {
        logger.info("Duplicate email suppressed", { to: input.to, subject: input.subject });
        return;
      }

      const configured = emailService.isConfigured(input.channel);
      const delivery = await repo.save(
        repo.create({
          channel: input.channel,
          recipient: input.to,
          subject: input.subject.slice(0, 255),
          bodyHtml: configured && !input.sensitive ? input.html : null,
          bodyText: configured && !input.sensitive ? input.text : null,
          dedupeKey,
          status: configured ? "PENDING" : "CANCELLED",
          attempts: 0,
          lastError: configured ? null : "SMTP is not configured for this channel",
        }),
      );
      if (!configured) {
        logger.info("Email not sent — SMTP not configured for this channel, logging instead", { channel: input.channel, to: input.to, subject: input.subject });
        return;
      }
      void attempt(delivery, { html: input.html, text: input.text }).catch((err) =>
        logger.error("Email delivery bookkeeping failed", { deliveryId: delivery.id, error: errorText(err) }),
      );
    } catch (err) {
      logger.error("Failed to queue email", { to: input.to, subject: input.subject, error: errorText(err) });
    }
  },

  /** One worker pass: retry every pending email whose backoff has elapsed. */
  async retryDue(now = new Date()): Promise<number> {
    const due = await AppDataSource.getRepository(EmailDelivery).find({
      where: { status: "PENDING", nextAttemptAt: LessThanOrEqual(now) },
      order: { nextAttemptAt: "ASC" },
      take: BATCH_SIZE,
    });
    for (const delivery of due) {
      if (delivery.bodyHtml && delivery.bodyText && delivery.attempts < env.EMAIL_MAX_ATTEMPTS) {
        await attempt(delivery, { html: delivery.bodyHtml, text: delivery.bodyText });
      } else {
        // Out of attempts, or nothing stored to resend (e.g. the process stopped mid-send).
        await AppDataSource.getRepository(EmailDelivery).update({ id: delivery.id, status: "PENDING" }, { status: "FAILED", nextAttemptAt: null });
      }
    }
    return due.length;
  },
};

let timer: NodeJS.Timeout | null = null;

export function startEmailRetryWorker(): void {
  if (timer) return;
  timer = setInterval(() => {
    void emailDeliveryService.retryDue().catch((err) => logger.error("Email retry pass failed", { error: errorText(err) }));
  }, env.EMAIL_WORKER_INTERVAL_MS);
}

export function stopEmailRetryWorker(): void {
  if (timer) clearInterval(timer);
  timer = null;
}
