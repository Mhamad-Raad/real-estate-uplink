import { describe, expect, it } from 'vitest';
import { fakeGateway, sessionInfo } from '../../../../tests/support/fake-gateway.ts';
import { inMemoryAuth } from '../../../../tests/support/in-memory-auth-app.ts';
import { staffAccount } from '../../../../tests/support/in-memory-auth.ts';
import { RateLimitedError } from '../../../shared/kernel/errors.ts';
import { InvalidCredentialsError } from '../domain/auth-errors.ts';
import type { CookieWrites } from './ports.ts';

const owner = staffAccount({ id: 'owner-1', role: 'owner', email: 'owner@example.com' });
const right = { email: owner.email, password: 'the right password' };
const wrong = { email: owner.email, password: 'a wrong password' };
const ownerAt = { ip: '198.51.100.1', requestId: 'r-1', userAgent: 'owner' };
const strangerAt = { ip: '203.0.113.66', requestId: 'r-2', userAgent: 'stranger' };
const noCookies = { header: null };

const asSent = (writes: CookieWrites) => ({
  header: writes.map((write) => write.split(';', 1)[0] ?? '').join('; '),
});

const setup = () => {
  const fake = fakeGateway();
  const auth = inMemoryAuth(fake.gateway);
  auth.staff.add(owner);
  return { ...fake, ...auth };
};

const answerOf = async (attempt: Promise<unknown>) => {
  const error: unknown = await attempt.catch((caught: unknown) => caught);
  if (error instanceof InvalidCredentialsError) return error.details?.triesLeft;
  return error instanceof RateLimitedError ? 'paused' : 'signedIn';
};

/** The owner signs in once, so this browser becomes known; its cookies as they come back. */
const knownBrowser = async (auth: ReturnType<typeof setup>) => {
  auth.answers.signIn = {
    kind: 'signedIn',
    session: sessionInfo({ staffId: owner.id }),
    cookies: [],
  };
  const outcome = await auth.useCases.signIn(noCookies, right, ownerAt);
  if (outcome.kind !== 'signedIn') throw new Error('Expected a sign-in');
  return asSent(outcome.cookies);
};

const strangerPausesTheEmail = async (auth: ReturnType<typeof setup>) => {
  auth.answers.signIn = { kind: 'invalid' };
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await answerOf(auth.useCases.signIn(noCookies, wrong, strangerAt));
  }
  expect(await answerOf(auth.useCases.signIn(noCookies, right, ownerAt))).toBe('paused');
};

describe('known devices', () => {
  it('a full sign-in sets a signed, httpOnly, strict cookie for the sign-in routes', async () => {
    const auth = setup();
    const browser = await knownBrowser(auth);
    expect(browser.header).toMatch(/^uplink\.known_device=owner-1\.[\w-]+\.0\.[\w-]+$/);
    auth.answers.signIn = {
      kind: 'signedIn',
      session: sessionInfo({ staffId: owner.id }),
      cookies: [],
    };
    const again = await auth.useCases.signIn(browser, right, ownerAt);
    expect(again.cookies.at(-1)).toMatch(
      /; Path=\/v1\/staff\/auth; Max-Age=7776000; HttpOnly; SameSite=Strict$/,
    );
  });

  it("a stranger's five wrong passwords do not pause the owner's known browser", async () => {
    const auth = setup();
    const browser = await knownBrowser(auth);
    await strangerPausesTheEmail(auth);
    auth.answers.signIn = {
      kind: 'signedIn',
      session: sessionInfo({ staffId: owner.id }),
      cookies: [],
    };
    expect(await answerOf(auth.useCases.signIn(browser, right, ownerAt))).toBe('signedIn');
  });

  it('a known browser has its own limit, which grows', async () => {
    const auth = setup();
    const browser = await knownBrowser(auth);
    auth.answers.signIn = { kind: 'invalid' };
    expect(await answerOf(auth.useCases.signIn(browser, wrong, ownerAt))).toBe(4);
    const pauses: number[] = [];
    for (let round = 0; round < 2; round += 1) {
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const error: unknown = await auth.useCases
          .signIn(browser, wrong, ownerAt)
          .catch((caught: unknown) => caught);
        if (error instanceof RateLimitedError) pauses.push(error.retryAfterSeconds);
      }
      auth.clock.advance(pauses.at(-1) ?? 0);
    }
    expect(pauses.slice(0, 1)).toEqual([900]);
    expect(pauses.at(-1)).toBe(1800);
    expect(await answerOf(auth.useCases.signIn(noCookies, wrong, strangerAt))).toBe(4);
  });

  it('ignores a cookie that was changed, is for another member, or was forgotten', async () => {
    const auth = setup();
    const browser = await knownBrowser(auth);
    auth.staff.add(staffAccount({ id: 'staff-2', email: 'other@example.com' }));
    const forged = { header: browser.header.replace('owner-1', 'staff-2') };
    await strangerPausesTheEmail(auth);
    const other = { email: 'other@example.com', password: 'x' };
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await answerOf(auth.useCases.signIn(noCookies, other, strangerAt));
    }
    expect(await answerOf(auth.useCases.signIn(forged, other, ownerAt))).toBe('paused');
    await auth.staff.forgetDevices(owner.id);
    expect(await answerOf(auth.useCases.signIn(browser, right, ownerAt))).toBe('paused');
  });

  it("a stranger's wrong sign-ins do not block a signed-in owner's password re-check", async () => {
    const auth = setup();
    await strangerPausesTheEmail(auth);
    auth.answers.passwordRight = true;
    const context = { actor: { id: owner.id, role: owner.role }, ip: ownerAt.ip, requestId: 'r' };
    const change = { currentPassword: 'right', newPassword: 'a new pass phrase' };
    const written = await auth.useCases.changePassword(
      { header: 'uplink.session_token=s' },
      context,
      owner,
      change,
    );
    expect(asSent(written).header).toMatch(/^uplink\.known_device=owner-1\.[\w-]+\.1\./);
  });

  it('a password reset forgets every other browser and makes this one known', async () => {
    const auth = setup();
    const before = await knownBrowser(auth);
    auth.answers.reset = { kind: 'ok', staffId: owner.id, hadPassword: true };
    const resetting = asSent(
      await auth.useCases.confirmPasswordReset(
        { token: 't'.repeat(43), newPassword: 'a new pass phrase' },
        ownerAt,
      ),
    );
    await strangerPausesTheEmail(auth);
    expect(await answerOf(auth.useCases.signIn(before, right, ownerAt))).toBe('paused');
    auth.answers.signIn = {
      kind: 'signedIn',
      session: sessionInfo({ staffId: owner.id }),
      cookies: [],
    };
    expect(await answerOf(auth.useCases.signIn(resetting, right, ownerAt))).toBe('signedIn');
  });

  it('a password change or a new phone keeps only this browser known', async () => {
    const auth = setup();
    const other = await knownBrowser(auth);
    const owner2fa = { ...owner, twoFactorEnabled: true };
    auth.staff.add(owner2fa);
    auth.answers.confirmRight = true;
    const context = { actor: { id: owner.id, role: owner.role }, ip: ownerAt.ip, requestId: 'r' };
    auth.staff.sessions.set('here', sessionInfo({ id: 'here', staffId: owner.id }));
    auth.staff.sessions.set('there', sessionInfo({ id: 'there', staffId: owner.id }));
    const here = asSent(
      await auth.useCases.confirmReplaceTwoFactor(context, owner2fa, {
        code: '123456',
        currentSessionId: 'here',
      }),
    );
    expect([...auth.staff.sessions.keys()]).toEqual(['here']);
    await strangerPausesTheEmail(auth);
    expect(await answerOf(auth.useCases.signIn(other, right, ownerAt))).toBe('paused');
    auth.answers.signIn = {
      kind: 'signedIn',
      session: sessionInfo({ staffId: owner.id }),
      cookies: [],
    };
    expect(await answerOf(auth.useCases.signIn(here, right, ownerAt))).toBe('signedIn');
  });

  it("is not paused by its address's limit, but still by its own", async () => {
    const auth = setup();
    const browser = await knownBrowser(auth);
    auth.answers.signIn = { kind: 'invalid' };
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const other = { email: `guess${String(attempt)}@example.com`, password: 'x' };
      await answerOf(auth.useCases.signIn(noCookies, other, ownerAt));
    }
    expect(await answerOf(auth.useCases.signIn(noCookies, wrong, ownerAt))).toBe('paused');
    expect(await answerOf(auth.useCases.signIn(browser, wrong, ownerAt))).toBe(4);
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await answerOf(auth.useCases.signIn(browser, wrong, ownerAt));
    }
    expect(await answerOf(auth.useCases.signIn(browser, right, ownerAt))).toBe('paused');
  });
});
