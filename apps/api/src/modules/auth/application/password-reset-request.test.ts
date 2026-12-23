import { describe, expect, it } from 'vitest';
import { fakeGateway, sessionInfo } from '../../../../tests/support/fake-gateway.ts';
import { inMemoryAuth } from '../../../../tests/support/in-memory-auth-app.ts';
import { staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import type { CookieWrites } from './ports.ts';

const member = staffAccount({ locale: 'en' });
const request = { email: member.email };
const strangerAt = (n: number) => ({
  ip: `198.51.100.${String(n)}`,
  requestId: 'r',
  userAgent: null,
});
const memberAt = { ip: '203.0.113.5', requestId: 'r', userAgent: null };
const noCookies = { header: null };
const LINK = 'A new password for Uplink';
const asSent = (writes: CookieWrites) => ({
  header: writes.map((write) => write.split(';', 1)[0] ?? '').join('; '),
});

const setup = () => {
  const fake = fakeGateway();
  const auth = inMemoryAuth(fake.gateway);
  auth.staff.add(member);
  const links = () => auth.mail.sent.filter((sent) => sent.subject === LINK).length;
  return { ...fake, ...auth, links };
};

const knownBrowser = async (auth: ReturnType<typeof setup>) => {
  auth.answers.signIn = { kind: 'signedIn', session: sessionInfo(), cookies: [] };
  const outcome = await auth.useCases.signIn(
    noCookies,
    { email: member.email, password: 'right' },
    memberAt,
  );
  return asSent(outcome.cookies);
};

describe('a stranger asking for reset links', () => {
  it('uses up the email limit and the daily cap, but not the member’s known browser', async () => {
    const auth = setup();
    const browser = await knownBrowser(auth);
    let minute = 0;
    for (const at of [0, 15, 30, 60, 75]) {
      auth.clock.advance((at - minute) * 60);
      minute = at;
      await auth.useCases.requestPasswordReset(noCookies, request, strangerAt(at));
      await auth.jobs.flush();
    }
    expect(auth.links()).toBe(5);
    auth.clock.advance(16 * 60);
    await auth.useCases.requestPasswordReset(noCookies, request, strangerAt(99));
    await auth.jobs.flush();
    expect(auth.links()).toBe(5);
    expect(auth.log.entries.at(-1)?.after).toEqual({ outcome: 'notSent', reason: 'dailyCap' });
    await auth.useCases.requestPasswordReset(browser, request, memberAt);
    await auth.jobs.flush();
    expect(auth.links()).toBe(6);
    expect(auth.log.entries.at(-1)?.after).toMatchObject({ fromKnownDevice: true });
  });

  it('gets the same answer once the email limit is used, and an audit entry', async () => {
    const auth = setup();
    for (let n = 0; n < 4; n += 1) {
      await expect(
        auth.useCases.requestPasswordReset(noCookies, request, strangerAt(n)),
      ).resolves.toBeUndefined();
    }
    expect(auth.log.entries.at(-1)?.after).toEqual({ outcome: 'notSent', reason: 'perEmail' });
  });

  it('a known browser has its own growing limit', async () => {
    const auth = setup();
    const browser = await knownBrowser(auth);
    for (let n = 0; n < 3; n += 1) {
      await auth.useCases.requestPasswordReset(browser, request, memberAt);
    }
    await expect(
      auth.useCases.requestPasswordReset(browser, request, memberAt),
    ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('gives back the 15-minute mark and the daily count when the email fails', async () => {
    const auth = setup();
    let failures = 1;
    const send = auth.mail.mailer.send;
    Object.assign(auth.mail.mailer, {
      send: (message: Parameters<typeof send>[0]) => {
        if (failures > 0) {
          failures -= 1;
          return Promise.reject(new Error('smtp down'));
        }
        return send(message);
      },
    });
    await auth.useCases.requestPasswordReset(noCookies, request, strangerAt(1));
    await expect(auth.jobs.flush()).rejects.toThrow('smtp down');
    await auth.useCases.requestPasswordReset(noCookies, request, strangerAt(2));
    await auth.jobs.flush();
    expect(auth.links()).toBe(1);
  });
});

describe('the reset alert', () => {
  const confirm = (auth: ReturnType<typeof setup>) =>
    auth.useCases.confirmPasswordReset(
      { token: 't'.repeat(43), newPassword: 'a pass phrase' },
      memberAt,
    );

  it('tells the member and the owners when a password they had is reset', async () => {
    const auth = setup();
    auth.staff.add(staffAccount({ id: 'owner-1', role: 'owner', email: 'owner@example.com' }));
    auth.answers.reset = { kind: 'ok', staffId: member.id, hadPassword: true };
    await confirm(auth);
    await auth.jobs.flush();
    expect(auth.mail.sent.map((sent) => [sent.to, sent.subject])).toEqual([
      ['member@example.com', 'Your Uplink password was reset'],
      ['owner@example.com', 'ئەندامێکی تیم وشەی نهێنیی نوێ کردەوە'],
    ]);
  });

  it("stays quiet for an invite's first password", async () => {
    const auth = setup();
    auth.staff.add(staffAccount({ id: 'owner-1', role: 'owner', email: 'owner@example.com' }));
    auth.answers.reset = { kind: 'ok', staffId: member.id, hadPassword: false };
    await confirm(auth);
    await auth.jobs.flush();
    expect(auth.mail.sent).toEqual([]);
  });
});
