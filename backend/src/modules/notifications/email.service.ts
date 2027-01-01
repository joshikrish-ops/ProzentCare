import nodemailer, { Transporter } from "nodemailer";
import { env } from "../../config/env";
import { EmailChannel } from "./notifications.types";

interface ChannelConfig {
  host?: string;
  port: number;
  secure: boolean;
  user?: string;
  password?: string;
  rejectUnauthorized: boolean;
  fromEmail: string;
  fromName: string;
}

/**
 * The "customer" channel falls back to the "vendor" one field-by-field when
 * unset — see env.ts's doc comment on `CUSTOMER_SMTP_*`. A deployment that
 * only cares about one mailbox sets `SMTP_*` alone and both channels use
 * it; one that wants a distinct customer-facing sender domain/name sets
 * `CUSTOMER_SMTP_*` and only that traffic uses it.
 */
function resolveChannelConfig(channel: EmailChannel): ChannelConfig {
  const vendor: ChannelConfig = {
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    user: env.SMTP_USER,
    password: env.SMTP_PASSWORD,
    rejectUnauthorized: env.SMTP_TLS_REJECT_UNAUTHORIZED,
    fromEmail: env.SMTP_FROM_EMAIL,
    fromName: env.SMTP_FROM_NAME,
  };
  if (channel === "vendor") return vendor;

  return {
    host: env.CUSTOMER_SMTP_HOST ?? vendor.host,
    port: env.CUSTOMER_SMTP_PORT ?? vendor.port,
    secure: env.CUSTOMER_SMTP_SECURE === undefined ? vendor.secure : env.CUSTOMER_SMTP_SECURE === "true",
    user: env.CUSTOMER_SMTP_USER ?? vendor.user,
    password: env.CUSTOMER_SMTP_PASSWORD ?? vendor.password,
    rejectUnauthorized:
      env.CUSTOMER_SMTP_TLS_REJECT_UNAUTHORIZED === undefined ? vendor.rejectUnauthorized : env.CUSTOMER_SMTP_TLS_REJECT_UNAUTHORIZED === "true",
    fromEmail: env.CUSTOMER_SMTP_FROM_EMAIL ?? vendor.fromEmail,
    fromName: env.CUSTOMER_SMTP_FROM_NAME ?? vendor.fromName,
  };
}

const transportCache = new Map<EmailChannel, Transporter | null>();

/**
 * `null` means "this channel has no SMTP host configured" — a real,
 * expected state for every sandbox/CI run and any deployment that hasn't
 * set up mail yet, not an error. `sendMail()` below treats a `null`
 * transport as "log the message instead of sending it," so the rest of the
 * app (ticket creation, assignment, ...) never has to check whether email
 * is configured before triggering a notification — see `notification.
 * service.ts`'s "never fails the underlying request" rule.
 */
function getTransport(channel: EmailChannel): Transporter | null {
  if (transportCache.has(channel)) return transportCache.get(channel)!;

  const config = resolveChannelConfig(channel);
  if (!config.host) {
    transportCache.set(channel, null);
    return null;
  }

  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user ? { user: config.user, pass: config.password } : undefined,
    tls: { rejectUnauthorized: config.rejectUnauthorized },
    connectionTimeout: env.SMTP_CONNECTION_TIMEOUT_MS,
    greetingTimeout: env.SMTP_CONNECTION_TIMEOUT_MS,
    socketTimeout: env.SMTP_CONNECTION_TIMEOUT_MS * 3,
  });
  transportCache.set(channel, transport);
  return transport;
}

export interface SendMailInput {
  channel: EmailChannel;
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Carries an account link or token: send once, never store the body. */
  sensitive?: boolean;
}

export const emailService = {
  isConfigured(channel: EmailChannel): boolean {
    return getTransport(channel) !== null;
  },

  /**
   * One SMTP transmission, which throws on failure. Callers do not use this
   * directly: emailDelivery.service.ts records status and retries around it.
   */
  async transmit(input: SendMailInput): Promise<void> {
    const config = resolveChannelConfig(input.channel);
    const transport = getTransport(input.channel);
    if (!transport) throw new Error("SMTP is not configured for this channel");
    await transport.sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to: input.to,
      subject: input.subject,
      html: input.html,
      text: input.text,
    });
  },

  /** Used only by `scripts/verifyEmailConfig.ts` — confirms SMTP credentials actually authenticate, without sending anything. */
  async verify(channel: EmailChannel): Promise<{ configured: boolean; ok: boolean; error?: string }> {
    const transport = getTransport(channel);
    if (!transport) return { configured: false, ok: false };
    try {
      await transport.verify();
      return { configured: true, ok: true };
    } catch (err) {
      return { configured: true, ok: false, error: err instanceof Error ? err.message : String(err) };
    }
  },
};
