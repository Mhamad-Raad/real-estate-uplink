import { apiErrorSchema, type StaffRole } from '@uplink/contracts';
import { auditLog, staff } from '@uplink/db';
import { inArray } from 'drizzle-orm';
import { afterAll, expect, inject } from 'vitest';
import { createApp, createUseCases } from '../../src/app.ts';
import { inMemoryMedia } from './media-use-cases.ts';
import { createResolveActor } from '../../src/modules/auth/interface/http/session-middleware.ts';
import { createBackground } from '../../src/shared/infrastructure/background.ts';
import { connectDatabase } from '../../src/shared/infrastructure/database.ts';
import { systemClock } from '../../src/shared/kernel/clock.ts';
import { wireAuth } from '../../src/wiring.ts';
import { TEST_LIMITS } from './in-memory-app.ts';
import { memoryMailer } from './in-memory-auth.ts';
import { memoryLogger } from './logger.ts';
import { DASHBOARD, nextCode, staffBrowser, tokenIn } from './staff-browser.ts';

/**
 * The whole API on the test database, with mail kept in memory. Each auth test file gets its own
 * copy and its own members (emails start with the file's prefix), so files can run side by side;
 * only `staff-auth-owner.test.ts` makes owners.
 */
export const staffAuthApp = (prefix: string, nodeEnv: 'test' | 'production' = 'test') => {
  const log = memoryLogger();
  const database = connectDatabase(
    { DATABASE_URL: inject('databaseUrl'), DATABASE_POOL_MAX: 4 },
    'api',
    log.logger,
  );
  afterAll(database.close);
  const { db } = database;
  const mail = memoryMailer();
  const background = createBackground(log.logger);
  const env = {
    NODE_ENV: 'test' as const,
    CORS_ORIGINS: ['https://www.example.com'],
    TRUST_PROXY: 0,
    DASHBOARD_ORIGIN: DASHBOARD,
    AUTH_SECRET: 'integration-test-secret-of-32-characters-or-more',
  };
  // Production also means secure (`__Host-`) cookies, as on the server.
  const auth = wireAuth({
    db,
    env: { ...env, NODE_ENV: nodeEnv },
    logger: log.logger,
    mailer: mail.mailer,
    background,
    clock: systemClock,
  });
  const app = createApp({
    env: {
      ...env,
      ...TEST_LIMITS,
      NODE_ENV: nodeEnv,
      MEDIA_PUBLIC_ORIGIN: 'https://media.example.com',
    },
    logger: log.logger,
    socketAddress: (c) => c.req.header('X-Test-Ip') ?? '203.0.113.1',
    checkReadiness: () => Promise.resolve({ ready: true, components: [] }),
    useCases: createUseCases(db, systemClock, inMemoryMedia().fileUseCases),
    auth: auth.useCases,
    rateLimiter: auth.limiter,
    resolveActor: createResolveActor(auth.useCases),
  });
  /** Every token, code and password a test used, to check none reached a log or the audit. */
  const secrets: string[] = [];
  const emailOf = (name: string) => `${prefix}-${name}@example.com`;

  const lastMailTo = async (email: string) => {
    await background.drain();
    const found = mail.sent.filter((message) => message.to === email).at(-1);
    if (found === undefined) throw new Error(`No email to ${email}`);
    return found;
  };

  /** Uses the newest link emailed to the member; returns its token. */
  const setPassword = async (email: string, password: string) => {
    const token = tokenIn((await lastMailTo(email)).text);
    secrets.push(token, password);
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

  /** Signs in with the password, then the next code from the app (faked clock). */
  const signInWithCode = async (email: string, password: string, totpUri: string) => {
    const { browser } = await signIn(email, password);
    const code = { method: 'totp', code: nextCode(totpUri) };
    expect((await browser.post('/v1/staff/auth/two-factor/verify', code)).status).toBe(200);
    return browser;
  };

  /** A member made straight in the database, who then sets a password from the invite. */
  const addMember = async (name: string, role: Exclude<StaffRole, 'owner'>, password: string) => {
    const [row] = await db
      .insert(staff)
      .values({ name, email: emailOf(name), role })
      .returning({ id: staff.id, version: staff.version, createdAt: staff.createdAt });
    if (row === undefined) throw new Error('No staff row');
    const member = {
      ...row,
      name,
      email: emailOf(name),
      role,
      locale: 'ckb' as const,
      isActive: true,
      twoFactorEnabled: false,
      deviceEpoch: 0,
      isSample: false,
    };
    await auth.owner.sendInvite(member);
    await setPassword(member.email, password);
    return member;
  };

  /** The audit rows about the given members. */
  const auditOf = (ids: readonly string[]) =>
    db
      .select()
      .from(auditLog)
      .where(inArray(auditLog.entityId, [...ids]));

  return {
    db,
    log,
    mail,
    background,
    auth,
    app,
    secrets,
    emailOf,
    lastMailTo,
    setPassword,
    signIn,
    signInWithCode,
    addMember,
    auditOf,
  };
};

export const errorOf = async (res: Response) => apiErrorSchema.parse(await res.json()).error;
