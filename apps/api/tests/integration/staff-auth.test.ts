import { apiErrorSchema, signInResponseSchema, staffSessionSchema } from '@uplink/contracts';
import {
  auditLog,
  staff,
  staffAccounts,
  staffSessions,
  staffTwoFactors,
  staffVerifications,
} from '@uplink/db';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createApp } from '../../src/app.ts';
import { pruneStaffAuth } from '../../src/modules/auth/infrastructure/prune-staff-auth.ts';
import { createBackground } from '../../src/shared/infrastructure/background.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import { systemClock } from '../../src/shared/kernel/clock.ts';
import { wireAuth } from '../../src/wiring.ts';
import { memoryMailer } from '../support/in-memory-auth.ts';
import { memoryLogger } from '../support/logger.ts';
import { DASHBOARD, staffBrowser, tokenIn, totpCode } from '../support/staff-browser.ts';

const log = memoryLogger();
const { db, close } = connectDatabase(
  { DATABASE_URL: inject('databaseUrl'), DATABASE_POOL_MAX: 4 },
  'api',
  log.logger,
);
const mail = memoryMailer();
const background = createBackground(log.logger);
const env = {
  NODE_ENV: 'test' as const,
  CORS_ORIGINS: [DASHBOARD],
  TRUST_PROXY: false,
  DASHBOARD_ORIGIN: DASHBOARD,
  AUTH_SECRET: 'integration-test-secret-of-32-characters-or-more',
  API_ORIGIN: 'http://127.0.0.1:4000',
};
const auth = wireAuth({
  db,
  env,
  logger: log.logger,
  mailer: mail.mailer,
  background,
  clock: systemClock,
});
const app = createApp({
  env,
  logger: log.logger,
  socketAddress: (c) => c.req.header('X-Test-Ip') ?? '203.0.113.1',
  checkReadiness: () => Promise.resolve({ ready: true, components: [] }),
  auth: auth.useCases,
  limiter: auth.limiter,
});
afterAll(close);

const PASSWORD = 'a long owner pass phrase';
const AGENT_PASSWORD = 'an agent pass phrase here';
const seen: string[] = [];

const errorCode = async (res: Response) => apiErrorSchema.parse(await res.json()).error;

const lastMailTo = async (email: string) => {
  await background.drain();
  const found = mail.sent.filter((message) => message.to === email).at(-1);
  if (found === undefined) throw new Error(`No email to ${email}`);
  return found;
};

const setPassword = async (email: string, password: string) => {
  const token = tokenIn((await lastMailTo(email)).text);
  seen.push(token);
  const res = await staffBrowser(app).post('/v1/staff/auth/password/reset', {
    token,
    newPassword: password,
  });
  expect(res.status).toBe(200);
  return token;
};

const signIn = async (email: string, password: string, ip?: string) => {
  const browser = staffBrowser(app, ip);
  const res = await browser.post('/v1/staff/auth/sign-in', { email, password });
  return { browser, res };
};

let totpUri = '';
let backupCodes: string[] = [];
let ownerId = '';

beforeAll(async () => {
  const owner = await auth.bootstrapOwner({ name: 'First Owner', email: 'Owner@Example.com' });
  ownerId = owner.id;
  await setPassword('owner@example.com', PASSWORD);
});

describe('the first owner', () => {
  it('can be made only once', async () => {
    await expect(
      auth.bootstrapOwner({ name: 'Second', email: 'second@example.com' }),
    ).rejects.toThrow('ownerExists');
  });

  it('signs in, but must turn on two-factor before anything else', async () => {
    const { browser, res } = await signIn('owner@example.com', PASSWORD);
    const body = signInResponseSchema.parse(await res.json());
    expect(body.status).toBe('signedIn');
    expect(body.status === 'signedIn' && body.session.twoFactorSetupRequired).toBe(true);
    const team = await browser.post('/v1/staff/team', {
      name: 'Agent',
      email: 'agent@example.com',
      role: 'agent',
    });
    expect(team.status).toBe(403);
    expect((await errorCode(team)).code).toBe('TWO_FACTOR_SETUP_REQUIRED');
    expect((await browser.get('/v1/staff/auth/session')).status).toBe(200);

    const setup = await browser.post('/v1/staff/auth/two-factor/setup', { password: PASSWORD });
    expect(setup.status).toBe(200);
    const started = (await setup.json()) as {
      totpUri: string;
      backupCodes: string[];
      manualKey: string;
    };
    totpUri = started.totpUri;
    backupCodes = started.backupCodes;
    seen.push(started.manualKey, ...backupCodes);
    expect(backupCodes).toHaveLength(10);

    const wrong = await browser.post('/v1/staff/auth/two-factor/confirm', { code: '000000' });
    expect((await errorCode(wrong)).code).toBe('TWO_FACTOR_INVALID');
    const confirm = await browser.post('/v1/staff/auth/two-factor/confirm', {
      code: totpCode(totpUri),
    });
    expect(confirm.status).toBe(200);
    const session = (await confirm.json()) as { session: unknown };
    expect(staffSessionSchema.parse(session.session).staff.hasTotp).toBe(true);
    const session2 = await browser.get('/v1/staff/auth/session');
    expect(session2.status).toBe(200);
  });

  it('keeps only hashes of the backup codes and an encrypted secret', async () => {
    const [row] = await db
      .select()
      .from(staffTwoFactors)
      .where(eq(staffTwoFactors.staffId, ownerId));
    const stored = JSON.stringify(row);
    for (const code of backupCodes) expect(stored).not.toContain(code);
    expect(stored).not.toContain(new URL(totpUri).searchParams.get('secret') ?? 'none');
    const [account] = await db
      .select()
      .from(staffAccounts)
      .where(eq(staffAccounts.staffId, ownerId));
    expect(account?.password).toMatch(/^\$argon2id\$/);
  });

  it('needs the code from the app on the next sign-in, with tries left', async () => {
    const { browser, res } = await signIn('owner@example.com', PASSWORD);
    expect(signInResponseSchema.parse(await res.json()).status).toBe('twoFactorRequired');
    const wrong = await browser.post('/v1/staff/auth/two-factor/verify', {
      method: 'totp',
      code: '000000',
    });
    expect(wrong.status).toBe(401);
    expect(await errorCode(wrong)).toMatchObject({
      code: 'TWO_FACTOR_INVALID',
      details: { triesLeft: 4 },
    });
    const right = await browser.post('/v1/staff/auth/two-factor/verify', {
      method: 'totp',
      code: totpCode(totpUri),
    });
    expect(right.status).toBe(200);
    expect((await browser.get('/v1/staff/auth/session')).status).toBe(200);
  });

  it('takes each backup code once', async () => {
    const code = backupCodes[0] ?? '';
    const first = await signIn('owner@example.com', PASSWORD);
    const used = await first.browser.post('/v1/staff/auth/two-factor/verify', {
      method: 'backup',
      code,
    });
    expect(used.status).toBe(200);
    const again = await signIn('owner@example.com', PASSWORD);
    const reused = await again.browser.post('/v1/staff/auth/two-factor/verify', {
      method: 'backup',
      code,
    });
    expect((await errorCode(reused)).code).toBe('TWO_FACTOR_INVALID');
  });

  it('ends the sign-in after five wrong codes', async () => {
    const { browser } = await signIn('owner@example.com', PASSWORD, '203.0.113.20');
    const answers: string[] = [];
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = await browser.post('/v1/staff/auth/two-factor/verify', {
        method: 'totp',
        code: '000000',
      });
      answers.push((await errorCode(res)).code);
    }
    expect(answers.at(-1)).toBe('TWO_FACTOR_CHALLENGE_EXPIRED');
    const late = await browser.post('/v1/staff/auth/two-factor/verify', {
      method: 'totp',
      code: totpCode(totpUri),
    });
    expect((await errorCode(late)).code).toBe('TWO_FACTOR_CHALLENGE_EXPIRED');
  });
});

/** A signed-in owner with two-factor done. */
const ownerBrowser = async () => {
  const { browser } = await signIn('owner@example.com', PASSWORD);
  await browser.post('/v1/staff/auth/two-factor/verify', {
    method: 'totp',
    code: totpCode(totpUri),
  });
  return browser;
};

describe('the team', () => {
  let agentId = '';

  it('the owner adds an agent, who sets a password and signs in without a code', async () => {
    const owner = await ownerBrowser();
    const res = await owner.post('/v1/staff/team', {
      name: 'Field Agent',
      email: 'agent@example.com',
      role: 'agent',
    });
    expect(res.status).toBe(201);
    agentId = ((await res.json()) as { id: string }).id;
    await setPassword('agent@example.com', AGENT_PASSWORD);
    const agent = await signIn('agent@example.com', AGENT_PASSWORD);
    expect(signInResponseSchema.parse(await agent.res.json()).status).toBe('signedIn');
    const refused = await agent.browser.post('/v1/staff/team', {
      name: 'Other',
      email: 'other@example.com',
      role: 'viewer',
    });
    expect((await errorCode(refused)).code).toBe('FORBIDDEN');
  });

  it('turning an agent off ends their sessions and stops sign-in', async () => {
    const agent = await signIn('agent@example.com', AGENT_PASSWORD);
    expect((await agent.browser.get('/v1/staff/auth/session')).status).toBe(200);
    const owner = await ownerBrowser();
    const off = await owner.patch(`/v1/staff/team/${agentId}`, {
      version: 1,
      role: 'agent',
      isActive: false,
    });
    expect(off.status).toBe(200);
    expect((await agent.browser.get('/v1/staff/auth/session')).status).toBe(401);
    const again = await signIn('agent@example.com', AGENT_PASSWORD);
    expect((await errorCode(again.res)).code).toBe('STAFF_DISABLED');
    const sessions = await db
      .select()
      .from(staffSessions)
      .where(eq(staffSessions.staffId, agentId));
    expect(sessions).toEqual([]);
  });

  it('the owner cannot turn themselves off', async () => {
    const owner = await ownerBrowser();
    const res = await owner.patch(`/v1/staff/team/${ownerId}`, {
      version: 1,
      role: 'owner',
      isActive: false,
    });
    expect((await errorCode(res)).code).toBe('STAFF_CHANGE_NOT_ALLOWED');
  });
});

describe('sessions', () => {
  const agentTwo = async () => {
    const owner = await ownerBrowser();
    const res = await owner.post('/v1/staff/team', {
      name: 'Second Agent',
      email: 'agent2@example.com',
      role: 'agent',
    });
    if (res.status === 201) await setPassword('agent2@example.com', AGENT_PASSWORD);
    return (await signIn('agent2@example.com', AGENT_PASSWORD, '203.0.113.30')).browser;
  };

  it('end when not used for a week', async () => {
    const browser = await agentTwo();
    expect((await browser.get('/v1/staff/auth/session')).status).toBe(200);
    await db.execute(
      sql`update staff_sessions set expires_at = now() - interval '1 minute' where staff_id = (select id from staff where email = 'agent2@example.com')`,
    );
    expect((await browser.get('/v1/staff/auth/session')).status).toBe(401);
  });

  it('end 30 days after sign-in, however recently used', async () => {
    const browser = await agentTwo();
    await db.execute(
      sql`update staff_sessions set created_at = now() - interval '31 days' where staff_id = (select id from staff where email = 'agent2@example.com')`,
    );
    expect((await browser.get('/v1/staff/auth/session')).status).toBe(401);
  });

  it('that ended are pruned by the worker', async () => {
    await db.execute(
      sql`update staff_sessions set expires_at = now() - interval '1 minute' where staff_id = (select id from staff where email = 'agent2@example.com')`,
    );
    await pruneStaffAuth(db, new Date());
    const left = await db.execute(
      sql`select count(*)::int as n from staff_sessions where expires_at < now() or created_at < now() - interval '30 days'`,
    );
    expect(left.rows[0]).toEqual({ n: 0 });
  });

  it('sign-out ends the session and clears the cookie', async () => {
    const browser = await agentTwo();
    const cookie = browser.cookieHeader();
    expect((await browser.post('/v1/staff/auth/sign-out')).status).toBe(200);
    expect(browser.jar.size).toBe(0);
    const reused = await app.request('/v1/staff/auth/session', { headers: { Cookie: cookie } });
    expect(reused.status).toBe(401);
  });
});

describe('password reset', () => {
  it('sends a link that works once and ends every session', async () => {
    const agent = await signIn('agent2@example.com', AGENT_PASSWORD, '203.0.113.40');
    expect((await agent.browser.get('/v1/staff/auth/session')).status).toBe(200);
    const asked = await staffBrowser(app, '203.0.113.41').post(
      '/v1/staff/auth/password/reset-request',
      { email: 'agent2@example.com' },
    );
    expect(asked.status).toBe(200);
    const token = await setPassword('agent2@example.com', 'a brand new pass phrase');
    expect((await agent.browser.get('/v1/staff/auth/session')).status).toBe(401);
    const again = await staffBrowser(app).post('/v1/staff/auth/password/reset', {
      token,
      newPassword: 'yet another pass phrase',
    });
    expect((await errorCode(again)).code).toBe('RESET_TOKEN_INVALID');
    const rows = await db.select().from(staffVerifications);
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it('refuses an expired link', async () => {
    await staffBrowser(app, '203.0.113.42').post('/v1/staff/auth/password/reset-request', {
      email: 'agent2@example.com',
    });
    const token = tokenIn((await lastMailTo('agent2@example.com')).text);
    seen.push(token);
    await db.update(staffVerifications).set({ expiresAt: new Date(Date.now() - 1000) });
    const res = await staffBrowser(app).post('/v1/staff/auth/password/reset', {
      token,
      newPassword: 'too late pass phrase',
    });
    expect((await errorCode(res)).code).toBe('RESET_TOKEN_INVALID');
  });

  it('answers the same for an email with no account, and sends nothing', async () => {
    const before = mail.sent.length;
    const res = await staffBrowser(app, '203.0.113.43').post(
      '/v1/staff/auth/password/reset-request',
      {
        email: 'nobody@example.com',
      },
    );
    expect(await res.json()).toEqual({ accepted: true });
    await background.drain();
    expect(mail.sent.length).toBe(before);
  });
});

describe('cross-site writes', () => {
  it('are refused from another origin, or when the browser says cross-site', async () => {
    const body = JSON.stringify({ email: 'owner@example.com', password: PASSWORD });
    const headers = { 'Content-Type': 'application/json' };
    const evil = await app.request('/v1/staff/auth/sign-in', {
      method: 'POST',
      headers: { ...headers, Origin: 'https://evil.example.net' },
      body,
    });
    expect(evil.status).toBe(403);
    expect((await errorCode(evil)).code).toBe('ORIGIN_NOT_ALLOWED');
    const crossSite = await app.request('/v1/staff/auth/sign-in', {
      method: 'POST',
      headers: { ...headers, 'Sec-Fetch-Site': 'cross-site' },
      body,
    });
    expect(crossSite.status).toBe(403);
  });
});

describe('wrong passwords', () => {
  it('count down, then lock the email, whether it has an account or not', async () => {
    for (const email of ['owner@example.com', 'nobody@example.com']) {
      const codes: unknown[] = [];
      for (let attempt = 0; attempt < 6; attempt += 1) {
        const { res } = await signIn(
          email,
          'not the password at all',
          `198.51.100.${String(attempt)}`,
        );
        const { code, details } = await errorCode(res);
        codes.push(code === 'INVALID_CREDENTIALS' ? details?.triesLeft : code);
      }
      expect(codes).toEqual([4, 3, 2, 1, 'RATE_LIMITED', 'RATE_LIMITED']);
    }
    const locked = await signIn('owner@example.com', PASSWORD);
    expect(locked.res.status).toBe(429);
    expect(locked.res.headers.get('Retry-After')).toMatch(/^\d+$/);
  });

  it('lock an address that tries many emails', async () => {
    const codes: string[] = [];
    for (let attempt = 0; attempt < 21; attempt += 1) {
      const { res } = await signIn(
        `guess${String(attempt)}@example.com`,
        'wrong password',
        '192.0.2.50',
      );
      codes.push((await errorCode(res)).code);
    }
    expect(codes.slice(0, 19).every((code) => code === 'INVALID_CREDENTIALS')).toBe(true);
    expect(codes.at(-1)).toBe('RATE_LIMITED');
  });
});

describe('secrets', () => {
  it('never reach a log line or an audit row', async () => {
    await background.drain();
    const rows = await db.select().from(auditLog);
    const actions = new Set(rows.map((row) => row.action));
    expect([...actions]).toEqual(
      expect.arrayContaining([
        'staff.create',
        'staff.signIn',
        'staff.signInFailed',
        'staff.signInPassword',
        'staff.signInBackupCode',
        'staff.enableTwoFactor',
        'staff.disable',
        'staff.resetPassword',
        'staff.requestPasswordReset',
        'staff.signOut',
      ]),
    );
    const written = JSON.stringify(rows) + JSON.stringify(log.lines);
    const secrets = [PASSWORD, AGENT_PASSWORD, 'a brand new pass phrase', ...seen];
    for (const secret of secrets) expect(written).not.toContain(secret);
    const [owner] = await db.select().from(staff).where(eq(staff.id, ownerId));
    expect(written).not.toContain(owner?.email ?? 'none');
  });
});
