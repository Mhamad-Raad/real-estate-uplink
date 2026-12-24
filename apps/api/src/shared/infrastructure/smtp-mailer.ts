import { createTransport } from 'nodemailer';
import type { Mailer, MailMessage } from '../kernel/mailer.ts';

export type SmtpOptions = {
  /** `smtp://host:port` locally (Mailpit), `smtps://user:key@host:465` for the provider. */
  readonly url: string;
  readonly from: string;
};

/** What the mailer needs from a transport; nodemailer's fits, and tests pass a fake one. */
export type MailTransport = {
  readonly sendMail: (mail: MailMessage & { readonly from: string }) => Promise<unknown>;
  readonly close: () => void;
};

const SEND_TIMEOUT_MS = 10_000;

// Only words the protocol itself uses: never anything taken from the server's reply.
const PROTOCOL_WORD = /^[A-Za-z_ ]{1,32}$/;

const wordOf = (error: unknown, name: string) => {
  if (typeof error !== 'object' || error === null || !(name in error)) return undefined;
  const value: unknown = Reflect.get(error, name);
  return typeof value === 'string' && PROTOCOL_WORD.test(value) ? value : undefined;
};

const numberOf = (error: unknown, name: string) => {
  if (typeof error !== 'object' || error === null || !(name in error)) return undefined;
  const value: unknown = Reflect.get(error, name);
  return typeof value === 'number' && Number.isInteger(value) ? value : undefined;
};

/**
 * A send that failed. The SMTP library puts the server's reply, which repeats the address, in
 * its message, so only the error code, the reply code and the command are kept.
 */
export class MailSendError extends Error {
  override readonly name = 'MailSendError';
  readonly code: string | undefined;
  readonly responseCode: number | undefined;
  readonly command: string | undefined;

  constructor(failure: unknown) {
    const code = wordOf(failure, 'code');
    const responseCode = numberOf(failure, 'responseCode');
    const command = wordOf(failure, 'command');
    const parts = [code, responseCode === undefined ? undefined : String(responseCode), command];
    const known = parts.filter((part) => part !== undefined);
    super(`Email could not be sent${known.length > 0 ? `: ${known.join(' ')}` : ''}`);
    this.code = code;
    this.responseCode = responseCode;
    this.command = command;
  }
}

/** Sends through the transport; a failure becomes a `MailSendError` without the reply. */
export const createTransportMailer = (
  transport: MailTransport,
  from: string,
): Mailer & { close: () => void } => ({
  send: async ({ to, subject, text }) => {
    try {
      await transport.sendMail({ from, to, subject, text });
    } catch (error) {
      throw new MailSendError(error);
    }
  },
  close: () => {
    transport.close();
  },
});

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
  return createTransportMailer(transport, from);
};
