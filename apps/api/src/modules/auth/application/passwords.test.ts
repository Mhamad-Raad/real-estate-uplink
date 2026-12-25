import { describe, expect, it } from 'vitest';
import { fakeGateway } from '../../../../tests/support/fake-gateway.ts';
import { inMemoryAuth } from '../../../../tests/support/in-memory-auth-app.ts';
import { staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import { ResetTokenInvalidError } from '../domain/auth-errors.ts';

const meta = { ip: '203.0.113.7', requestId: 'r-1', userAgent: null };
const noCookies = { header: null };

const setup = () => {
  const fake = fakeGateway();
  const auth = inMemoryAuth(fake.gateway);
  auth.staff.add(staffAccount({ locale: 'en' }));
  auth.staff.add(staffAccount({ id: 'off-1', email: 'off@example.com', isActive: false }));
  return { ...fake, ...auth };
};

describe('requestPasswordReset', () => {
  it('emails an active member in their language, after the answer', async () => {
    const { useCases, mail, jobs, log } = setup();
    await useCases.requestPasswordReset(noCookies, { email: 'MEMBER@example.com' }, meta);
    expect(mail.sent).toEqual([]);
    await jobs.flush();
    expect(mail.sent[0]?.subject).toBe('A new password for Uplink');
    expect(mail.sent[0]?.text).toContain('ends in 1 hour.');
    expect(log.entries.map((entry) => entry.action)).toEqual(['staff.requestPasswordReset']);
  });

  it('sends nothing for an unknown or turned-off email, with the same answer', async () => {
    const { useCases, mail, jobs } = setup();
    await expect(
      useCases.requestPasswordReset(noCookies, { email: 'nobody@example.com' }, meta),
    ).resolves.toBeUndefined();
    await expect(
      useCases.requestPasswordReset(noCookies, { email: 'off@example.com' }, meta),
    ).resolves.toBeUndefined();
    await jobs.flush();
    expect(mail.sent).toEqual([]);
  });

  it('limits requests per email without saying so', async () => {
    const { useCases, jobs, mail, log } = setup();
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const from = { ...meta, ip: `10.0.0.${String(attempt)}` };
      await expect(
        useCases.requestPasswordReset(noCookies, { email: 'member@example.com' }, from),
      ).resolves.toBeUndefined();
      await jobs.flush();
    }
    expect(mail.sent.length).toBeLessThanOrEqual(3);
    expect(log.entries.at(-1)?.after).toEqual({ outcome: 'notSent', reason: 'perEmail' });
  });

  it('sends no new link while one from the last 15 minutes still works', async () => {
    const { useCases, mail, jobs, clock, log } = setup();
    const ask = () =>
      useCases.requestPasswordReset(noCookies, { email: 'member@example.com' }, meta);
    await ask();
    await jobs.flush();
    clock.advance(14 * 60);
    await expect(ask()).resolves.toBeUndefined();
    await jobs.flush();
    expect(mail.sent).toHaveLength(1);
    expect(log.entries.at(-1)?.after).toEqual({ outcome: 'notSent', reason: 'recentLink' });
    clock.advance(60);
    await ask();
    await jobs.flush();
    const links = mail.sent.filter((sent) => sent.subject === 'A new password for Uplink');
    expect(links).toHaveLength(2);
  });

  it('sends a link again at once after the last one was used', async () => {
    const { useCases, answers, mail, jobs } = setup();
    const ask = () =>
      useCases.requestPasswordReset(noCookies, { email: 'member@example.com' }, meta);
    await ask();
    await jobs.flush();
    answers.reset = { kind: 'ok', staffId: 'staff-1', hadPassword: true };
    await useCases.confirmPasswordReset(
      { token: 'x'.repeat(43), newPassword: 'a pass phrase' },
      meta,
    );
    await ask();
    await jobs.flush();
    const links = mail.sent.filter((sent) => sent.subject === 'A new password for Uplink');
    expect(links).toHaveLength(2);
  });

  it('sends at most five reset emails to a member in a day', async () => {
    const { useCases, mail, jobs, clock, log } = setup();
    for (let hour = 0; hour < 7; hour += 1) {
      await useCases.requestPasswordReset(noCookies, { email: 'member@example.com' }, meta);
      await jobs.flush();
      clock.advance(60 * 60);
    }
    expect(mail.sent).toHaveLength(5);
    expect(log.entries.at(-1)?.after).toEqual({ outcome: 'notSent', reason: 'dailyCap' });
  });
});

describe('confirmPasswordReset', () => {
  it('refuses a bad token', async () => {
    const { useCases } = setup();
    await expect(
      useCases.confirmPasswordReset(
        { token: 'x'.repeat(43), newPassword: 'a new pass phrase' },
        meta,
      ),
    ).rejects.toThrow(ResetTokenInvalidError);
  });

  it('records a reset without the password', async () => {
    const { useCases, answers, log } = setup();
    answers.reset = { kind: 'ok', staffId: 'staff-1', hadPassword: true };
    await useCases.confirmPasswordReset(
      { token: 'x'.repeat(43), newPassword: 'a new pass phrase' },
      meta,
    );
    expect(log.entries[0]).toMatchObject({ action: 'staff.resetPassword', entityId: 'staff-1' });
    expect(JSON.stringify(log.entries)).not.toContain('a new pass phrase');
  });
});
