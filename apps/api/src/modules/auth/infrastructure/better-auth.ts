import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from '@uplink/contracts';
import {
  staff,
  staffAccounts,
  staffSessions,
  staffTwoFactors,
  staffVerifications,
  type Database,
} from '@uplink/db';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { twoFactor } from 'better-auth/plugins/two-factor';
import { eq } from 'drizzle-orm';
import { hkdfSync } from 'node:crypto';
import type { Logger } from '../../../shared/kernel/logger.ts';
import {
  RESET_LINK_SECONDS,
  SESSION_IDLE_SECONDS,
  SESSION_REFRESH_SECONDS,
} from '../domain/session-policy.ts';
import { hashPassword, verifyPassword } from './argon2-password-hasher.ts';
import { createBackupCodeHasher } from './backup-code-storage.ts';

export type StaffAuthOptions = {
  readonly db: Database;
  /** At least 32 random characters; signs cookies and encrypts two-factor secrets. */
  readonly secret: string;
  /** Where the API is served, so the library knows its own address. */
  readonly baseUrl: string;
  readonly secureCookies: boolean;
  readonly logger: Logger;
};

export const STAFF_DISABLED_CODE = 'STAFF_DISABLED';

const COOKIE_PREFIX = 'uplink';
export const TWO_FACTOR_ISSUER = 'Uplink';

/**
 * One key per use, derived from AUTH_SECRET, so a key leaked from one use (or one library) says
 * nothing about the others. The library's key signs cookies and encrypts app secrets.
 */
const subkey = (secret: string, use: string) =>
  Buffer.from(hkdfSync('sha256', secret, 'uplink-staff-auth', use, 32)).toString('base64url');

/** The library's messages, without the values it adds after them (they can hold secrets). */
const authLogger = (logger: Logger) => ({
  level: 'warn' as const,
  log: (level: 'debug' | 'info' | 'success' | 'warn' | 'error', message: string) => {
    const method = level === 'error' ? 'error' : level === 'warn' ? 'warn' : 'debug';
    logger[method]({ source: 'auth' }, message);
  },
});

/** Turned-off staff get no new session, whichever way they sign in. */
const refuseDisabledStaff = (db: Database) => async (session: { readonly userId: string }) => {
  const [row] = await db
    .select({ banned: staff.banned })
    .from(staff)
    .where(eq(staff.id, session.userId));
  if (row === undefined || row.banned) {
    throw new APIError('FORBIDDEN', { code: STAFF_DISABLED_CODE, message: 'Staff is turned off' });
  }
};

const SESSION_OPTIONS = {
  modelName: 'staffSessions',
  fields: { userId: 'staffId' },
  expiresIn: SESSION_IDLE_SECONDS,
  updateAge: SESSION_REFRESH_SECONDS,
  // Changing the password or two-factor asks for the password again, which is stronger.
  freshAge: 0,
  // Every request reads the session row, so turning someone off ends their sessions at once.
  cookieCache: { enabled: false },
};

const EMAIL_AND_PASSWORD = {
  enabled: true,
  disableSignUp: true,
  minPasswordLength: PASSWORD_MIN_LENGTH,
  maxPasswordLength: PASSWORD_MAX_LENGTH,
  password: { hash: hashPassword, verify: verifyPassword },
  resetPasswordTokenExpiresIn: RESET_LINK_SECONDS,
  revokeSessionsOnPasswordReset: true,
};

const twoFactorPlugin = (backupCodes: ReturnType<typeof createBackupCodeHasher>) =>
  twoFactor({
    issuer: TWO_FACTOR_ISSUER,
    // Signing in from a device it trusted before would skip the code; we always ask.
    trustDeviceMaxAge: 1,
    backupCodeOptions: { amount: 10, length: 10, storeBackupCodes: backupCodes.storage },
    schema: { twoFactor: { modelName: 'staffTwoFactors', fields: { userId: 'staffId' } } },
  });

/**
 * Better Auth as a library: the API never mounts its routes, so only our own routes (with our
 * contracts, limits and audit) reach it. Sign-up is off, sessions live in Postgres, tokens in
 * links are stored hashed, and passwords use Argon2id.
 */
export const createStaffAuth = (options: StaffAuthOptions) => {
  const backupCodes = createBackupCodeHasher(subkey(options.secret, 'backup-codes'));
  const auth = betterAuth({
    appName: TWO_FACTOR_ISSUER,
    baseURL: options.baseUrl,
    basePath: '/v1/staff/auth',
    secret: subkey(options.secret, 'auth-library'),
    database: drizzleAdapter(options.db, {
      provider: 'pg',
      schema: { staff, staffSessions, staffAccounts, staffVerifications, staffTwoFactors },
    }),
    user: { modelName: 'staff' },
    session: SESSION_OPTIONS,
    account: {
      modelName: 'staffAccounts',
      fields: { userId: 'staffId' },
      accountLinking: { enabled: false },
    },
    verification: { modelName: 'staffVerifications', storeIdentifier: 'hashed' },
    emailAndPassword: EMAIL_AND_PASSWORD,
    databaseHooks: { session: { create: { before: refuseDisabledStaff(options.db) } } },
    plugins: [twoFactorPlugin(backupCodes)],
    rateLimit: { enabled: false },
    telemetry: { enabled: false },
    logger: authLogger(options.logger),
    advanced: {
      cookiePrefix: COOKIE_PREFIX,
      useSecureCookies: options.secureCookies,
      defaultCookieAttributes: { httpOnly: true, sameSite: 'lax', path: '/' },
      ipAddress: { disableIpTracking: true },
      database: { generateId: false },
    },
  });
  return { auth, hashBackupCode: backupCodes.hashCode };
};

export type StaffAuth = ReturnType<typeof createStaffAuth>;
