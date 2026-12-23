import { createTransport } from 'nodemailer';
import type { Mailer } from '../kernel/mailer.ts';

export type SmtpOptions = {
  /** `smtp://host:port` locally (Mailpit), `smtps://user:key@host:465` for the provider. */
  readonly url: string;
  readonly from: string;
};

const SEND_TIMEOUT_MS = 10_000;

/** One SMTP transport for every email; it works with Mailpit and with Resend's SMTP. */
export const createSmtpMailer = ({ url, from }: SmtpOptions): Mailer & { close: () => void } => {
  const parsed = new URL(url);
  const secure = parsed.protocol === 'smtps:';
  const transport = createTransport({
    host: parsed.hostname,
    port: Number(parsed.port || (secure ? 465 : 587)),
    secure,
    ...(parsed.username === ''
      ? {}
      : {
          auth: {
            user: decodeURIComponent(parsed.username),
            pass: decodeURIComponent(parsed.password),
          },
        }),
    connectionTimeout: SEND_TIMEOUT_MS,
    greetingTimeout: SEND_TIMEOUT_MS,
    socketTimeout: SEND_TIMEOUT_MS,
  });
  return {
    send: async ({ to, subject, text }) => {
      await transport.sendMail({ from, to, subject, text });
    },
    close: () => {
      transport.close();
    },
  };
};
