import { describe, expect, it } from 'vitest';
import { errorOf, staffAuthApp } from '../support/staff-auth-app.ts';
import { staffBrowser, tokenIn } from '../support/staff-browser.ts';

const t = staffAuthApp('limits');
const PASSWORD = 'a member pass phrase';

const codeOrTries = async (res: Response) => {
  const { code, details } = await errorOf(res);
  return code === 'INVALID_CREDENTIALS' ? details?.triesLeft : code;
};

describe('wrong passwords', () => {
  it('count down, then pause the email, whether it has an account or not', async () => {
    const member = await t.addMember('countdown', 'agent', PASSWORD);
    for (const email of [member.email, t.emailOf('nobody')]) {
      const answers: unknown[] = [];
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const { res } = await t.signIn(email, 'not the password at all');
        answers.push(await codeOrTries(res));
      }
      expect(answers).toEqual([4, 3, 2, 1, 'RATE_LIMITED', 'RATE_LIMITED']);
    }
    const paused = await t.signIn(member.email, PASSWORD);
    expect(paused.res.status).toBe(429);
    expect(paused.res.headers.get('Retry-After')).toMatch(/^\d+$/);
  });

  it('let at most five of twenty parallel guesses reach the password check', async () => {
    const member = await t.addMember('parallel', 'agent', PASSWORD);
    const answers = await Promise.all(
      Array.from({ length: 20 }, async () =>
        codeOrTries((await t.signIn(member.email, 'a parallel guess')).res),
      ),
    );
    const checked = (await t.auditOf([member.id])).filter(
      (row) => row.action === 'staff.signInFailed',
    );
    expect(checked.length).toBeLessThanOrEqual(5);
    expect(answers.filter((answer) => answer === 'RATE_LIMITED').length).toBeGreaterThanOrEqual(15);
  });

  it('pause an address that tries many emails', async () => {
    const codes: unknown[] = [];
    for (let attempt = 0; attempt < 21; attempt += 1) {
      const { res } = await t.signIn(t.emailOf(`guess${String(attempt)}`), 'wrong', '192.0.2.50');
      codes.push(await codeOrTries(res));
    }
    expect(codes.slice(0, 19).every((code) => typeof code === 'number')).toBe(true);
    expect(codes.at(-1)).toBe('RATE_LIMITED');
  });

  it('tell the member by email when sign-in pauses, and a reset lifts the pause', async () => {
    const member = await t.addMember('told', 'agent', PASSWORD);
    for (let attempt = 0; attempt < 5; attempt += 1) await t.signIn(member.email, 'wrong guess');
    await t.background.drain();
    const told = t.mail.sent.filter((message) => message.to === member.email).at(-1);
    expect(told?.subject).toBe('چوونەژوورەوە بۆ Uplink ڕاگیرا');
    expect((await t.signIn(member.email, PASSWORD)).res.status).toBe(429);
    await staffBrowser(t.app).post('/v1/staff/auth/password/reset-request', {
      email: member.email,
    });
    await t.setPassword(member.email, 'a fresh pass phrase now');
    expect((await t.signIn(member.email, 'a fresh pass phrase now')).res.status).toBe(200);
  });
});

describe('a known device', () => {
  it("is not paused by a stranger's wrong passwords, and neither is its re-check", async () => {
    const member = await t.addMember('known', 'agent', PASSWORD);
    const { browser, res } = await t.signIn(member.email, PASSWORD);
    expect(res.status).toBe(200);
    expect([...browser.jar.keys()]).toContain('uplink.known_device');
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await t.signIn(member.email, 'a stranger guessing');
    }
    expect((await t.signIn(member.email, PASSWORD)).res.status).toBe(429);
    const again = await browser.post('/v1/staff/auth/sign-in', {
      email: member.email,
      password: PASSWORD,
    });
    expect(again.status).toBe(200);
    const change = await browser.post('/v1/staff/auth/password/change', {
      currentPassword: PASSWORD,
      newPassword: 'a known device pass phrase',
    });
    expect(change.status).toBe(200);
    t.secrets.push('a known device pass phrase');
  });
});

describe('a reset', () => {
  it("makes the browser that used the link known, so a stranger's guesses do not pause it", async () => {
    const member = await t.addMember('reset', 'agent', PASSWORD);
    const resetting = staffBrowser(t.app);
    await resetting.post('/v1/staff/auth/password/reset-request', { email: member.email });
    const token = tokenIn((await t.lastMailTo(member.email)).text);
    const fresh = 'a reset pass phrase here';
    t.secrets.push(token, fresh);
    const reset = await resetting.post('/v1/staff/auth/password/reset', {
      token,
      newPassword: fresh,
    });
    expect(reset.status).toBe(200);
    for (let attempt = 0; attempt < 5; attempt += 1) await t.signIn(member.email, 'a guess');
    expect((await t.signIn(member.email, fresh)).res.status).toBe(429);
    const own = await resetting.post('/v1/staff/auth/sign-in', {
      email: member.email,
      password: fresh,
    });
    expect(own.status).toBe(200);
  });
});

describe('the password typed again while signed in', () => {
  it('counts per member, so a signed-in browser cannot guess it, apart from sign-in', async () => {
    const member = await t.addMember('again', 'agent', PASSWORD);
    const { browser } = await t.signIn(member.email, PASSWORD);
    const codes: unknown[] = [];
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = await browser.post('/v1/staff/auth/password/change', {
        currentPassword: 'not it at all',
        newPassword: 'a brand new pass phrase',
      });
      codes.push((await errorOf(res)).code);
    }
    expect(codes).toEqual([...Array<string>(4).fill('INVALID_CREDENTIALS'), 'RATE_LIMITED']);
    const twoFactor = await browser.post('/v1/staff/auth/two-factor/setup', { password: PASSWORD });
    expect(twoFactor.status).toBe(429);
    expect((await t.signIn(member.email, PASSWORD)).res.status).toBe(200);
  });
});

describe('secrets', () => {
  it('never reach a log line', async () => {
    await t.background.drain();
    const written = JSON.stringify(t.log.lines);
    for (const secret of [PASSWORD, ...t.secrets]) expect(written).not.toContain(secret);
  });
});
