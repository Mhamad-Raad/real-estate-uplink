import { staff, staffSessions, staffVerifications } from '@uplink/db';
import { eq, sql } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { pruneStaffAuth } from '../../src/modules/auth/infrastructure/prune-staff-auth.ts';
import { errorOf, staffAuthApp } from '../support/staff-auth-app.ts';
import { DASHBOARD, staffBrowser, tokenIn, totpCode } from '../support/staff-browser.ts';

const t = staffAuthApp('sessions');
const PASSWORD = 'a member pass phrase';

const sessionsOf = (staffId: string) =>
  t.db.select().from(staffSessions).where(eq(staffSessions.staffId, staffId));

describe('sessions', () => {
  it('end when not used for a week', async () => {
    const member = await t.addMember('idle', 'agent', PASSWORD);
    const { browser } = await t.signIn(member.email, PASSWORD);
    expect((await browser.get('/v1/staff/auth/session')).status).toBe(200);
    await t.db
      .update(staffSessions)
      .set({ expiresAt: sql`now() - interval '1 minute'` })
      .where(eq(staffSessions.staffId, member.id));
    expect((await browser.get('/v1/staff/auth/session')).status).toBe(401);
  });

  it('move their end on use, except for a read that asks not to (the server renders)', async () => {
    const member = await t.addMember('refresh', 'agent', PASSWORD);
    const { browser } = await t.signIn(member.email, PASSWORD);
    await t.db
      .update(staffSessions)
      .set({ expiresAt: sql`now() + interval '5 days'` })
      .where(eq(staffSessions.staffId, member.id));
    const endOf = async () => (await sessionsOf(member.id))[0]?.expiresAt.getTime() ?? 0;
    const before = await endOf();
    const quiet = await t.app.request('/v1/staff/auth/session', {
      headers: {
        Cookie: browser.cookieHeader(),
        'X-Session-Refresh': 'off',
        'X-Test-Ip': '10.8.0.1',
      },
    });
    expect(quiet.status).toBe(200);
    expect(quiet.headers.getSetCookie()).toEqual([]);
    expect(await endOf()).toBe(before);
    const used = await browser.get('/v1/staff/auth/session');
    expect(
      used.headers.getSetCookie().some((write) => write.startsWith('uplink.session_token=')),
    ).toBe(true);
    expect(await endOf()).toBeGreaterThan(before + 24 * 60 * 60 * 1000);
  });

  it('end 30 days after sign-in, however recently used, and the worker prunes them', async () => {
    const member = await t.addMember('old', 'agent', PASSWORD);
    const { browser } = await t.signIn(member.email, PASSWORD);
    await t.signIn(member.email, PASSWORD);
    await t.db
      .update(staffSessions)
      .set({ createdAt: sql`now() - interval '31 days'` })
      .where(eq(staffSessions.staffId, member.id));
    expect((await browser.get('/v1/staff/auth/session')).status).toBe(401);
    await pruneStaffAuth(t.db, new Date());
    expect(await sessionsOf(member.id)).toEqual([]);
  });

  it('a new sign-in in the same browser ends the one it had', async () => {
    const member = await t.addMember('twice', 'agent', PASSWORD);
    const browser = staffBrowser(t.app);
    await browser.post('/v1/staff/auth/sign-in', { email: member.email, password: PASSWORD });
    await browser.post('/v1/staff/auth/sign-in', { email: member.email, password: PASSWORD });
    expect(await sessionsOf(member.id)).toHaveLength(1);
  });

  it('sign-out ends the session and clears the cookie', async () => {
    const member = await t.addMember('out', 'agent', PASSWORD);
    const { browser } = await t.signIn(member.email, PASSWORD);
    const cookie = browser.cookieHeader();
    expect((await browser.post('/v1/staff/auth/sign-out')).status).toBe(200);
    // Only the known-device cookie stays: the browser is still one the member used.
    expect([...browser.jar.keys()]).toEqual(['uplink.known_device']);
    const reused = await t.app.request('/v1/staff/auth/session', { headers: { Cookie: cookie } });
    expect(reused.status).toBe(401);
  });
});

describe('changing the password', () => {
  it('needs the current one, keeps this session and ends the others', async () => {
    const member = await t.addMember('change', 'agent', PASSWORD);
    const here = await t.signIn(member.email, PASSWORD);
    const elsewhere = await t.signIn(member.email, PASSWORD);
    const wrong = await here.browser.post('/v1/staff/auth/password/change', {
      currentPassword: 'not the password',
      newPassword: 'a changed pass phrase',
    });
    expect((await errorOf(wrong)).code).toBe('INVALID_CREDENTIALS');
    const res = await here.browser.post('/v1/staff/auth/password/change', {
      currentPassword: PASSWORD,
      newPassword: 'a changed pass phrase',
    });
    expect(res.status).toBe(200);
    t.secrets.push('a changed pass phrase');
    expect((await here.browser.get('/v1/staff/auth/session')).status).toBe(200);
    expect((await elsewhere.browser.get('/v1/staff/auth/session')).status).toBe(401);
    expect((await t.signIn(member.email, 'a changed pass phrase')).res.status).toBe(200);
  });
});

describe('password reset', () => {
  const ask = (email: string) =>
    staffBrowser(t.app).post('/v1/staff/auth/password/reset-request', { email });

  it('works once, ends every session, and stops older links', async () => {
    const member = await t.addMember('reset', 'agent', PASSWORD);
    const { browser } = await t.signIn(member.email, PASSWORD);
    await ask(member.email);
    const older = tokenIn((await t.lastMailTo(member.email)).text);
    await ask(member.email);
    const token = await t.setPassword(member.email, 'a brand new pass phrase');
    t.secrets.push(older);
    expect((await browser.get('/v1/staff/auth/session')).status).toBe(401);
    for (const used of [token, older]) {
      const again = await staffBrowser(t.app).post('/v1/staff/auth/password/reset', {
        token: used,
        newPassword: 'yet another pass phrase',
      });
      expect((await errorOf(again)).code).toBe('RESET_TOKEN_INVALID');
    }
    const rows = await t.db.select().from(staffVerifications);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('refuses an expired link', async () => {
    const member = await t.addMember('expired', 'agent', PASSWORD);
    await ask(member.email);
    const token = tokenIn((await t.lastMailTo(member.email)).text);
    t.secrets.push(token);
    await t.db
      .update(staffVerifications)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(staffVerifications.value, member.id));
    const res = await staffBrowser(t.app).post('/v1/staff/auth/password/reset', {
      token,
      newPassword: 'too late pass phrase',
    });
    expect((await errorOf(res)).code).toBe('RESET_TOKEN_INVALID');
  });

  it('answers the same for no account and for sample rows, and sends nothing', async () => {
    await t.db.insert(staff).values({
      name: 'Sample',
      email: t.emailOf('sample'),
      role: 'agent',
      isSample: true,
    });
    const before = t.mail.sent.length;
    for (const email of [t.emailOf('nobody'), t.emailOf('sample')]) {
      expect(await (await ask(email)).json()).toEqual({ accepted: true });
    }
    await t.background.drain();
    expect(t.mail.sent.length).toBe(before);
  });
});

describe('two-factor for an agent', () => {
  it('is optional: an agent may turn it on and off again with the password', async () => {
    const member = await t.addMember('optional', 'agent', PASSWORD);
    const { browser } = await t.signIn(member.email, PASSWORD);
    const setup = await browser.post('/v1/staff/auth/two-factor/setup', { password: PASSWORD });
    const { totpUri, manualKey } = (await setup.json()) as { totpUri: string; manualKey: string };
    t.secrets.push(manualKey);
    const on = await browser.post('/v1/staff/auth/two-factor/confirm', { code: totpCode(totpUri) });
    expect(on.status).toBe(200);
    const off = await browser.post('/v1/staff/auth/two-factor/disable', { password: PASSWORD });
    expect(off.status).toBe(200);
    const session = (await (await browser.get('/v1/staff/auth/session')).json()) as {
      session: { staff: { hasTotp: boolean } };
    };
    expect(session.session.staff.hasTotp).toBe(false);
  });
});

describe('the other staff routes', () => {
  it('need a signed-in member, found from the session cookie', async () => {
    const browser = staffBrowser(t.app);
    for (const path of ['/v1/staff/areas', '/v1/staff/settings']) {
      expect((await browser.get(path)).status, path).toBe(401);
    }
    const member = await t.addMember('reader', 'agent', PASSWORD);
    const { browser: signedIn } = await t.signIn(member.email, PASSWORD);
    const res = await signedIn.get('/v1/staff/areas');
    expect(res.status).toBe(200);
    expect(res.headers.get('Cache-Control')).toBe('private, no-store');
  });
});

describe('browsers on other sites', () => {
  it('cannot write with the cookie, from another origin or when the browser says cross-site', async () => {
    const body = JSON.stringify({ email: t.emailOf('x'), password: PASSWORD });
    const headers = { 'Content-Type': 'application/json' };
    const evil = await t.app.request('/v1/staff/auth/sign-in', {
      method: 'POST',
      headers: { ...headers, Origin: 'https://evil.example.net' },
      body,
    });
    expect((await errorOf(evil)).code).toBe('ORIGIN_NOT_ALLOWED');
    const crossSite = await t.app.request('/v1/staff/auth/sign-in', {
      method: 'POST',
      headers: { ...headers, 'Sec-Fetch-Site': 'cross-site' },
      body,
    });
    expect(crossSite.status).toBe(403);
  });

  it('are never readable from another page: staff routes have no CORS', async () => {
    const staffRoute = await t.app.request('/v1/staff/auth/session', {
      headers: { Origin: DASHBOARD },
    });
    expect(staffRoute.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(staffRoute.headers.get('Access-Control-Allow-Credentials')).toBeNull();
    const fromSite = await t.app.request('/v1/staff/auth/session', {
      headers: { Origin: 'https://www.example.com' },
    });
    expect(fromSite.headers.get('Access-Control-Allow-Origin')).toBeNull();
    const publicRoute = await t.app.request('/v1/public/app-config', {
      headers: { Origin: 'https://www.example.com' },
    });
    expect(publicRoute.headers.get('Access-Control-Allow-Origin')).toBe('https://www.example.com');
    expect(publicRoute.headers.get('Access-Control-Allow-Credentials')).toBeNull();
  });
});

describe('the API docs in production', () => {
  const production = staffAuthApp('docs', 'production');

  it('need a full staff session', async () => {
    expect((await production.app.request('/v1/docs')).status).toBe(401);
    const admin = await production.addMember('admin', 'admin', PASSWORD);
    const setupNeeded = await production.signIn(admin.email, PASSWORD);
    const refused = await setupNeeded.browser.get('/v1/docs');
    expect(refused.status).toBe(403);
    expect((await errorOf(refused)).code).toBe('TWO_FACTOR_SETUP_REQUIRED');
    const agent = await production.addMember('agent', 'agent', PASSWORD);
    const signedIn = await production.signIn(agent.email, PASSWORD);
    expect((await signedIn.browser.get('/v1/docs')).status).toBe(200);
  });
});

/** The attributes of the cookie with this name among the answer's Set-Cookie lines. */
const cookieWrite = (res: Response, name: string) => {
  const write = res.headers.getSetCookie().find((line) => line.startsWith(`${name}=`)) ?? '';
  return write.split(';').map((part) => part.trim().toLowerCase());
};

describe('cookies in production', () => {
  const production = staffAuthApp('hostcookie', 'production');

  it('are __Host- cookies (Secure, path /, no Domain) that sign-in reads back', async () => {
    const member = await production.addMember('cookies', 'agent', PASSWORD);
    const { browser, res } = await production.signIn(member.email, PASSWORD);
    const session = cookieWrite(res, '__Host-uplink.session_token');
    expect(session).toEqual(
      expect.arrayContaining(['path=/', 'secure', 'httponly', 'samesite=lax']),
    );
    expect(session.some((part) => part.startsWith('domain='))).toBe(false);
    const device = cookieWrite(res, '__Secure-uplink.known_device');
    expect(device).toEqual(
      expect.arrayContaining(['path=/v1/staff/auth', 'secure', 'samesite=strict']),
    );
    expect((await browser.get('/v1/staff/auth/session')).status).toBe(200);
    const setup = await browser.post('/v1/staff/auth/two-factor/setup', { password: PASSWORD });
    const { totpUri, manualKey } = (await setup.json()) as { totpUri: string; manualKey: string };
    production.secrets.push(manualKey);
    const first = totpCode(totpUri);
    expect((await browser.post('/v1/staff/auth/two-factor/confirm', { code: first })).status).toBe(
      200,
    );
    await browser.post('/v1/staff/auth/sign-out');
    const again = await browser.post('/v1/staff/auth/sign-in', {
      email: member.email,
      password: PASSWORD,
    });
    expect(cookieWrite(again, '__Host-uplink.two_factor')).toEqual(
      expect.arrayContaining(['path=/', 'secure']),
    );
    // A code works once, so the next one comes from the next 30 seconds.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 30_000 });
    try {
      const code = { method: 'totp', code: totpCode(totpUri) };
      expect((await browser.post('/v1/staff/auth/two-factor/verify', code)).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('secrets', () => {
  it('never reach a log line or an audit row', async () => {
    await t.background.drain();
    const ids = (await t.db.select({ id: staff.id }).from(staff)).map((row) => row.id);
    const written = JSON.stringify(await t.auditOf(ids)) + JSON.stringify(t.log.lines);
    for (const secret of [PASSWORD, ...t.secrets]) expect(written).not.toContain(secret);
  });
});
