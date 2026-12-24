import { staffAccounts, staffTwoFactors, type Database } from '@uplink/db';
import { symmetricDecrypt, symmetricEncrypt } from 'better-auth/crypto';
import { and, eq } from 'drizzle-orm';
import type { AuthGateway } from '../application/ports.ts';
import { verifyPassword } from './argon2-password-hasher.ts';
import { TWO_FACTOR_ISSUER, type StaffAuth } from './better-auth.ts';
import { newTotpSecret, totpUri, verifyTotp } from './totp.ts';

type ReplacementCalls = Pick<
  AuthGateway,
  'startReplaceTotp' | 'confirmReplaceTotp' | 'checkPassword'
>;

/**
 * Moving two-factor to a new phone, which the library cannot do without turning it off first.
 * The new secret is encrypted the library's way and kept aside; it replaces the current one in
 * one guarded update, only once a code from it is right.
 */
export const createTotpReplacement = (staffAuth: StaffAuth, db: Database): ReplacementCalls => ({
  checkPassword: async (staffId, password) => {
    const [account] = await db
      .select({ hash: staffAccounts.password })
      .from(staffAccounts)
      .where(and(eq(staffAccounts.staffId, staffId), eq(staffAccounts.providerId, 'credential')));
    if (account === undefined || account.hash === null) return false;
    return verifyPassword({ hash: account.hash, password });
  },
  startReplaceTotp: async (staff, ttlSeconds) => {
    const { secretConfig } = await staffAuth.auth.$context;
    const secret = newTotpSecret();
    const pending = await symmetricEncrypt({ key: secretConfig, data: secret });
    const rows = await db
      .update(staffTwoFactors)
      .set({
        pendingSecret: pending,
        pendingSecretExpiresAt: new Date(Date.now() + ttlSeconds * 1000),
      })
      .where(and(eq(staffTwoFactors.staffId, staff.id), eq(staffTwoFactors.verified, true)))
      .returning({ id: staffTwoFactors.id });
    if (rows.length === 0) throw new Error('No two-factor setup to replace');
    return { totpUri: totpUri(TWO_FACTOR_ISSUER, staff.email, secret) };
  },
  confirmReplaceTotp: async (staffId, code) => {
    const [row] = await db
      .select({
        pending: staffTwoFactors.pendingSecret,
        expiresAt: staffTwoFactors.pendingSecretExpiresAt,
      })
      .from(staffTwoFactors)
      .where(eq(staffTwoFactors.staffId, staffId));
    const pending = row?.pending ?? null;
    const expiresAt = row?.expiresAt ?? null;
    if (pending === null || expiresAt === null || expiresAt.getTime() <= Date.now()) return false;
    const { secretConfig } = await staffAuth.auth.$context;
    const secret = await symmetricDecrypt({ key: secretConfig, data: pending });
    if (!verifyTotp(secret, code, Date.now())) return false;
    return swap(db, staffId, pending);
  },
});

/** Only the secret that was checked goes in; a newer start in between makes this a no-op. */
const swap = async (db: Database, staffId: string, pending: string) => {
  const swapped = await db
    .update(staffTwoFactors)
    .set({
      secret: pending,
      pendingSecret: null,
      pendingSecretExpiresAt: null,
      failedVerificationCount: 0,
      lockedUntil: null,
    })
    .where(and(eq(staffTwoFactors.staffId, staffId), eq(staffTwoFactors.pendingSecret, pending)))
    .returning({ id: staffTwoFactors.id });
  return swapped.length > 0;
};
