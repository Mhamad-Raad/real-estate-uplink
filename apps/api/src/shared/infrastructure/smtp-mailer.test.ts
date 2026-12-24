import { describe, expect, it } from 'vitest';
import { memoryLogger } from '../../../tests/support/logger.ts';
import { createBackground } from './background.ts';
import { createTransportMailer, MailSendError, type MailTransport } from './smtp-mailer.ts';

const ADDRESS = 'owner.private@example.com';

// What nodemailer throws when the server refuses the recipient: the reply, with the address,
// is in the message and in `response`.
const rejected = () =>
  Object.assign(
    new Error(
      `Can't send mail - all recipients were rejected: 550 5.1.1 <${ADDRESS}>: Recipient address rejected`,
    ),
    {
      code: 'EENVELOPE',
      responseCode: 550,
      command: 'RCPT TO',
      response: `550 5.1.1 <${ADDRESS}>: Recipient address rejected`,
      rejected: [ADDRESS],
    },
  );

const refusingTransport = (): MailTransport => ({
  sendMail: () => Promise.reject(rejected()),
  close: () => undefined,
});

const message = { to: ADDRESS, subject: 'Hello', text: 'Body' };

describe('the SMTP mailer', () => {
  it('turns a refused send into an error with only the codes', async () => {
    const mailer = createTransportMailer(refusingTransport(), 'Uplink <team@example.com>');
    const error: unknown = await mailer.send(message).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(MailSendError);
    expect(error).toMatchObject({ code: 'EENVELOPE', responseCode: 550, command: 'RCPT TO' });
    expect(JSON.stringify(error)).not.toContain(ADDRESS);
    expect(String(error)).not.toContain(ADDRESS);
    expect(error).not.toHaveProperty('cause');
  });

  it('keeps the address out of the log line of a failed background send', async () => {
    const { lines, logger } = memoryLogger();
    const background = createBackground(logger);
    const mailer = createTransportMailer(refusingTransport(), 'team@example.com');
    background.run('passwordReset.email', () => mailer.send(message));
    await background.drain();
    expect(lines).toHaveLength(1);
    expect(JSON.stringify(lines)).not.toContain(ADDRESS);
    expect(JSON.stringify(lines)).toContain('EENVELOPE 550 RCPT TO');
  });

  it('drops a field that is not a protocol word', async () => {
    const odd = Object.assign(new Error(ADDRESS), { code: `<${ADDRESS}>`, command: 42 });
    const mailer = createTransportMailer(
      { sendMail: () => Promise.reject(odd), close: () => undefined },
      'team@example.com',
    );
    const error: unknown = await mailer.send(message).catch((caught: unknown) => caught);
    expect(error).toMatchObject({ message: 'Email could not be sent', code: undefined });
  });
});
