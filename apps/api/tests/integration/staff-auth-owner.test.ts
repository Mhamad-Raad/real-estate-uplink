import {
  signInResponseSchema,
  staffSessionSchema,
  twoFactorSetupResponseSchema,
} from '@uplink/contracts';
import { staff, staffAccounts, staffTwoFactors, staffVerifications } from '@uplink/db';
import { eq } from 'drizzle-orm';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { errorOf, staffAuthApp } from '../support/staff-auth-app.ts';
import { nextCode, staffBrowser, tokenIn } from '../support/staff-browser.ts';

vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });

const t = staffAuthApp('owner');
const PASSWORD = 'a long owner pass phrase';
const OWNER_EMAIL = 'first.owner@example.com';
let ownerId = '';
let totpUri = '';
let backupCodes: string[] = [];

beforeAll(async () => {
  // Seed data may hold sample owners; they are not people and never block the first owner.
  await t.db.insert(staff).values({
    name: 'Sample Owner',
    email: 'sample.owner@example.com',
    role: 'owner',
    isSample: true,
  });
  const owner = await t.auth.owner.bootstrapOwner({
    name: 'First Owner',
    email: 'First.Owner@Example.com',
  });
  ownerId = owner.id;
  await t.auth.owner.sendInvite(owner);
  await t.setPassword(OWNER_EMAIL, PASSWORD);
});

const verify = (browser: ReturnType<typeof staffBrowser>, method: string, code: string) =>
  browser.post('/v1/staff/auth/two-factor/verify', { method, code });
/** A signed-in owner with two-factor done. */
const ownerBrowser = () => t.signInWithCode(OWNER_EMAIL, PASSWORD, totpUri);

describe('the first owner', () => {
  it('can be made only once', async () => {
    await expect(
      t.auth.owner.bootstrapOwner({ name: 'Second', email: 'second@example.com' }),
    ).rejects.toThrow('ownerExists');
  });

  it('must turn on two-factor before anything else', async () => {
    const { browser, res } = await t.signIn(OWNER_EMAIL, PASSWORD);
    const body = signInResponseSchema.parse(await res.json());
    expect(body.status === 'signedIn' && body.session.twoFactorSetupRequired).toBe(true);
    const team = await browser.post('/v1/staff/team', {
      name: 'A',
      email: 'a@example.com',
      role: 'agent',
    });
    expect((await errorOf(team)).code).toBe('TWO_FACTOR_SETUP_REQUIRED');

    const setup = await browser.post('/v1/staff/auth/two-factor/setup', { password: PASSWORD });
    const started = twoFactorSetupResponseSchema.parse(await setup.json());
    totpUri = started.totpUri;
    backupCodes = [...started.backupCodes];
    t.secrets.push(started.manualKey, ...backupCodes);

    const wrong = await browser.post('/v1/staff/auth/two-factor/confirm', { code: '000000' });
    expect((await errorOf(wrong)).code).toBe('TWO_FACTOR_INVALID');
    const confirm = await browser.post('/v1/staff/auth/two-factor/confirm', {
      code: nextCode(totpUri),
    });
    expect(confirm.status).toBe(200);
    const { session } = (await confirm.json()) as { session: unknown };
    const confirmed = staffSessionSchema.parse(session);
    expect(confirmed.staff.hasTotp).toBe(true);
    expect(new Date(confirmed.expiresAt).getTime()).toBeGreaterThan(Date.now());
    expect((await browser.get('/v1/staff/auth/session')).status).toBe(200);
    const again = await browser.post('/v1/staff/auth/two-factor/confirm', {
      code: nextCode(totpUri),
    });
    expect((await errorOf(again)).code).toBe('TWO_FACTOR_ALREADY_ENABLED');
  });

  it('keeps only hashes of the backup codes, an encrypted secret and an Argon2id hash', async () => {
    const [row] = await t.db
      .select()
      .from(staffTwoFactors)
      .where(eq(staffTwoFactors.staffId, ownerId));
    const stored = JSON.stringify(row);
    for (const code of backupCodes) expect(stored).not.toContain(code);
    expect(stored).not.toContain(new URL(totpUri).searchParams.get('secret') ?? 'none');
    const [account] = await t.db
      .select()
      .from(staffAccounts)
      .where(eq(staffAccounts.staffId, ownerId));
    expect(account?.password).toMatch(/^\$argon2id\$/);
  });
});

describe('signing in with a code', () => {
  it('says how many tries are left, then takes the right code', async () => {
    const { browser, res } = await t.signIn(OWNER_EMAIL, PASSWORD);
    expect(signInResponseSchema.parse(await res.json()).status).toBe('twoFactorRequired');
    const wrong = await verify(browser, 'totp', '000000');
    expect(await errorOf(wrong)).toMatchObject({
      code: 'TWO_FACTOR_INVALID',
      details: { triesLeft: 4 },
    });
    expect((await verify(browser, 'totp', nextCode(totpUri))).status).toBe(200);
  });

  it('refuses a code that was already used, and keeps no session for it', async () => {
    const code = nextCode(totpUri);
    const first = await t.signIn(OWNER_EMAIL, PASSWORD);
    expect((await verify(first.browser, 'totp', code)).status).toBe(200);
    const copy = await t.signIn(OWNER_EMAIL, PASSWORD);
    expect((await errorOf(await verify(copy.browser, 'totp', code))).code).toBe(
      'TWO_FACTOR_CHALLENGE_EXPIRED',
    );
    expect((await copy.browser.get('/v1/staff/auth/session')).status).toBe(401);
  });

  it('takes each backup code once', async () => {
    const code = backupCodes[0] ?? '';
    const first = await t.signIn(OWNER_EMAIL, PASSWORD);
    expect((await verify(first.browser, 'backup', code)).status).toBe(200);
    const again = await t.signIn(OWNER_EMAIL, PASSWORD);
    expect((await errorOf(await verify(again.browser, 'backup', code))).code).toBe(
      'TWO_FACTOR_INVALID',
    );
  });

  it('ends the sign-in after five wrong codes', async () => {
    const { browser } = await t.signIn(OWNER_EMAIL, PASSWORD, '203.0.113.20');
    const codes: string[] = [];
    for (let attempt = 0; attempt < 5; attempt += 1) {
      codes.push((await errorOf(await verify(browser, 'totp', '000000'))).code);
    }
    expect(codes.at(-1)).toBe('TWO_FACTOR_CHALLENGE_EXPIRED');
    const late = await verify(browser, 'totp', nextCode(totpUri));
    expect((await errorOf(late)).code).toBe('TWO_FACTOR_CHALLENGE_EXPIRED');
    // Let this member's wrong codes age out of the window before the next tests.
    vi.setSystemTime(Date.now() + 16 * 60_000);
  });
});

describe('recovery', () => {
  it('new backup codes need the password and a code; the old ones stop working', async () => {
    const owner = await ownerBrowser();
    const res = await owner.post('/v1/staff/auth/two-factor/backup-codes', {
      password: PASSWORD,
      code: nextCode(totpUri),
    });
    expect(res.status).toBe(200);
    const fresh = ((await res.json()) as { backupCodes: string[] }).backupCodes;
    t.secrets.push(...fresh);
    const old = await t.signIn(OWNER_EMAIL, PASSWORD);
    const refused = await verify(old.browser, 'backup', backupCodes[1] ?? '');
    expect((await errorOf(refused)).code).toBe('TWO_FACTOR_INVALID');
    backupCodes = fresh;
  });

  it('a new phone: the old app works until the new one is confirmed', async () => {
    const owner = await ownerBrowser();
    const replace = '/v1/staff/auth/two-factor/replace';
    const alone = await owner.post(replace, { password: PASSWORD, method: 'totp', code: '000000' });
    expect((await errorOf(alone)).code).toBe('TWO_FACTOR_INVALID');
    const current = { password: PASSWORD, method: 'totp', code: nextCode(totpUri) };
    const started = await owner.post(replace, current);
    const replacing = (await started.json()) as { totpUri: string; manualKey: string };
    t.secrets.push(replacing.manualKey);
    await ownerBrowser();
    const confirm = await owner.post('/v1/staff/auth/two-factor/replace/confirm', {
      code: nextCode(replacing.totpUri),
    });
    expect(confirm.status).toBe(200);
    const old = await t.signIn(OWNER_EMAIL, PASSWORD);
    const refused = await verify(old.browser, 'totp', nextCode(totpUri));
    expect((await errorOf(refused)).code).toBe('TWO_FACTOR_INVALID');
    totpUri = replacing.totpUri;
    await ownerBrowser();
  });
});

describe('the team', () => {
  const AGENT_EMAIL = 'owner-agent@example.com';
  const AGENT_PASSWORD = 'an agent pass phrase here';
  let agentId = '';

  it('the owner adds an agent, who sets a password and cannot manage the team', async () => {
    const owner = await ownerBrowser();
    const res = await owner.post('/v1/staff/team', {
      name: 'Field Agent',
      email: AGENT_EMAIL,
      role: 'agent',
    });
    expect(res.status).toBe(201);
    agentId = ((await res.json()) as { id: string }).id;
    await t.setPassword(AGENT_EMAIL, AGENT_PASSWORD);
    const agent = await t.signIn(AGENT_EMAIL, AGENT_PASSWORD);
    const refused = await agent.browser.post('/v1/staff/team', {
      name: 'O',
      email: 'o@example.com',
      role: 'viewer',
    });
    expect((await errorOf(refused)).code).toBe('FORBIDDEN');
    const link = await owner.post(`/v1/staff/team/${agentId}/password-link`);
    expect(link.status).toBe(200);
    await t.setPassword(AGENT_EMAIL, AGENT_PASSWORD);
  });

  it('turning an agent off ends their sessions and links, and stops sign-in', async () => {
    const agent = await t.signIn(AGENT_EMAIL, AGENT_PASSWORD);
    await staffBrowser(t.app).post('/v1/staff/auth/password/reset-request', {
      email: AGENT_EMAIL,
    });
    await t.background.drain();
    const owner = await ownerBrowser();
    const off = await owner.patch(`/v1/staff/team/${agentId}`, {
      version: 1,
      role: 'agent',
      isActive: false,
    });
    expect(off.status).toBe(200);
    expect((await agent.browser.get('/v1/staff/auth/session')).status).toBe(401);
    const again = await t.signIn(AGENT_EMAIL, AGENT_PASSWORD);
    expect((await errorOf(again.res)).code).toBe('INVALID_CREDENTIALS');
    const links = await t.db
      .select()
      .from(staffVerifications)
      .where(eq(staffVerifications.value, agentId));
    expect(links).toEqual([]);
  });

  it('the owner cannot change themselves', async () => {
    const owner = await ownerBrowser();
    const res = await owner.patch(`/v1/staff/team/${ownerId}`, {
      version: 1,
      role: 'owner',
      isActive: false,
    });
    expect(res.status).toBe(409);
    expect(await errorOf(res)).toMatchObject({
      code: 'STAFF_CHANGE_NOT_ALLOWED',
      details: { reason: 'self' },
    });
  });

  it('an invite link stops working when it expires', async () => {
    const owner = await ownerBrowser();
    const res = await owner.post('/v1/staff/team', {
      name: 'Late',
      email: 'owner-late@example.com',
      role: 'viewer',
    });
    const { id } = (await res.json()) as { id: string };
    const token = tokenIn((await t.lastMailTo('owner-late@example.com')).text);
    t.secrets.push(token);
    await t.db
      .update(staffVerifications)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(staffVerifications.value, id));
    const late = await staffBrowser(t.app).post('/v1/staff/auth/password/reset', {
      token,
      newPassword: 'too late pass phrase',
    });
    expect((await errorOf(late)).code).toBe('RESET_TOKEN_INVALID');
  });
});

describe('secrets', () => {
  it('never reach a log line or an audit row', async () => {
    await t.background.drain();
    const rows = await t.auditOf([ownerId]);
    const actions = new Set(rows.map((row) => row.action));
    for (const action of [
      'staff.create',
      'staff.signIn',
      'staff.signInPassword',
      'staff.signInBackupCode',
      'staff.startTwoFactor',
      'staff.twoFactorSetupFailed',
      'staff.enableTwoFactor',
      'staff.twoFactorFailed',
      'staff.twoFactorCodeReused',
      'staff.twoFactorChallengeEnded',
      'staff.newBackupCodes',
      'staff.replaceTwoFactor',
    ]) {
      expect(actions).toContain(action);
    }
    const written = JSON.stringify(rows) + JSON.stringify(t.log.lines);
    for (const secret of [PASSWORD, ...t.secrets]) expect(written).not.toContain(secret);
    expect(written).not.toContain(OWNER_EMAIL);
  });
});
