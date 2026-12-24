import { boolean, index, integer, pgTable, text, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { at, id, timestamps, version } from './columns.ts';
import { locale, staffRole } from './enums.ts';

// Staff login tables, shaped for Better Auth (user, session, account, verification and the
// two-factor plugin) with our table names. Ids are made by the database.

export const staff = pgTable('staff', {
  id: id(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  role: staffRole().notNull().default('viewer'),
  // The language of the emails we send them.
  locale: locale().notNull().default('ckb'),
  banned: boolean().notNull().default(false),
  banReason: text(),
  banExpires: at(),
  twoFactorEnabled: boolean().notNull().default(false),
  // Raised when a password reset or turning the member off forgets every browser they used.
  deviceEpoch: integer().notNull().default(0),
  isSample: boolean().notNull().default(false),
  version: version(),
  ...timestamps(),
});

const staffId = () =>
  uuid()
    .notNull()
    .references(() => staff.id, { onDelete: 'cascade' });

export const staffSessions = pgTable(
  'staff_sessions',
  {
    id: id(),
    staffId: staffId(),
    token: text().notNull().unique(),
    expiresAt: at().notNull(),
    ipAddress: text(),
    userAgent: text(),
    impersonatedBy: uuid().references(() => staff.id, { onDelete: 'set null' }),
    ...timestamps(),
  },
  (t) => [index().on(t.staffId), index().on(t.impersonatedBy), index().on(t.expiresAt)],
);

export const staffAccounts = pgTable(
  'staff_accounts',
  {
    id: id(),
    staffId: staffId(),
    accountId: text().notNull(),
    providerId: text().notNull(),
    accessToken: text(),
    refreshToken: text(),
    idToken: text(),
    accessTokenExpiresAt: at(),
    refreshTokenExpiresAt: at(),
    scope: text(),
    password: text(),
    ...timestamps(),
  },
  (t) => [index().on(t.staffId)],
);

export const staffVerifications = pgTable(
  'staff_verifications',
  {
    id: id(),
    identifier: text().notNull(),
    value: text().notNull(),
    expiresAt: at().notNull(),
    ...timestamps(),
  },
  (t) => [index().on(t.identifier), index().on(t.expiresAt)],
);

export const staffTwoFactors = pgTable(
  'staff_two_factors',
  {
    id: id(),
    staffId: staffId(),
    secret: text().notNull(),
    backupCodes: text().notNull(),
    // Fails closed: a two-factor setup counts only once its first code was checked.
    verified: boolean().notNull().default(false),
    failedVerificationCount: integer().notNull().default(0),
    lockedUntil: at(),
    // A new app secret waiting for its first code; the current one keeps working until then.
    pendingSecret: text(),
    pendingSecretExpiresAt: at(),
  },
  // One setup per staff member: a second row would leave the sign-in check unsure which to use.
  (t) => [uniqueIndex().on(t.staffId)],
);

/**
 * Sign-in pauses after too many wrong passwords or codes, one row per limit and subject (a hash:
 * subjects are emails, staff ids and addresses). Each pause in a day lasts longer; the last kind
 * holds until a password reset.
 */
export const staffSignInLocks = pgTable(
  'staff_sign_in_locks',
  {
    key: text().primaryKey(),
    locks: integer().notNull(),
    firstLockedAt: at().notNull(),
    lockedUntil: at().notNull(),
    untilReset: boolean().notNull().default(false),
    expiresAt: at().notNull(),
  },
  (t) => [index().on(t.expiresAt)],
);
