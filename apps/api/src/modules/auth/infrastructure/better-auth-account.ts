import { randomBytes } from 'node:crypto';
import type { AuthGateway } from '../application/ports.ts';
import {
  codeOf,
  headersOf,
  LOST_RACE,
  withPassword,
  WRONG_CODE,
  WRONG_PASSWORD,
  writesOf,
} from './better-auth-calls.ts';
import type { StaffAuth } from './better-auth.ts';

const RESET_PREFIX = 'reset-password:';
const TOKEN_BYTES = 32;

type AccountCalls = Pick<
  AuthGateway,
  | 'startTwoFactor'
  | 'confirmTwoFactor'
  | 'disableTwoFactor'
  | 'changePassword'
  | 'checkTotp'
  | 'spendBackupCode'
  | 'newBackupCodes'
>;
type TokenCalls = Pick<AuthGateway, 'issuePasswordToken' | 'resetPassword'>;

const startTwoFactorWith =
  ({ auth }: StaffAuth): AuthGateway['startTwoFactor'] =>
  async (cookies, password) => {
    try {
      const result = await auth.api.enableTwoFactor({
        body: { password },
        headers: headersOf(cookies),
      });
      if (result.method !== 'totp') throw new Error('Two-factor started without an app code');
      return { kind: 'started', totpUri: result.totpURI, backupCodes: result.backupCodes };
    } catch (error) {
      const code = codeOf(error);
      if (WRONG_PASSWORD.has(code)) return { kind: 'wrongPassword' };
      if (code === 'TOTP_ALREADY_ENABLED') return { kind: 'alreadyEnabled' };
      throw error;
    }
  };

const confirmTwoFactorWith =
  ({ auth }: StaffAuth): AuthGateway['confirmTwoFactor'] =>
  async (cookies, code) => {
    try {
      const { headers } = await auth.api.verifyTOTP({
        body: { code },
        headers: headersOf(cookies),
        returnHeaders: true,
      });
      return { kind: 'ok', cookies: writesOf(headers) };
    } catch (error) {
      const errorCode = codeOf(error);
      if (WRONG_CODE.has(errorCode) || errorCode === 'TOTP_NOT_ENABLED') return { kind: 'invalid' };
      throw error;
    }
  };

/** With a signed-in session and two-factor on, the library only checks the code. */
const checkTotpWith =
  ({ auth }: StaffAuth): AuthGateway['checkTotp'] =>
  async (cookies, code) => {
    try {
      await auth.api.verifyTOTP({ body: { code }, headers: headersOf(cookies) });
      return true;
    } catch (error) {
      if (WRONG_CODE.has(codeOf(error))) return false;
      throw error;
    }
  };

/** With a signed-in session the library only spends the code; no new session is made. */
const spendBackupCodeWith =
  ({ auth, hashBackupCode }: StaffAuth): AuthGateway['spendBackupCode'] =>
  async (cookies, code) => {
    try {
      await auth.api.verifyBackupCode({
        body: { code: hashBackupCode(code), disableSession: true },
        headers: headersOf(cookies),
      });
      return true;
    } catch (error) {
      const errorCode = codeOf(error);
      if (WRONG_CODE.has(errorCode) || errorCode === LOST_RACE) return false;
      throw error;
    }
  };

const accountCalls = (staffAuth: StaffAuth): AccountCalls => ({
  checkTotp: checkTotpWith(staffAuth),
  spendBackupCode: spendBackupCodeWith(staffAuth),
  newBackupCodes: async (cookies, password) =>
    withPassword(async () => {
      const result = await staffAuth.auth.api.generateBackupCodes({
        body: { password },
        headers: headersOf(cookies),
      });
      return { backupCodes: result.backupCodes };
    }),
  startTwoFactor: startTwoFactorWith(staffAuth),
  confirmTwoFactor: confirmTwoFactorWith(staffAuth),
  disableTwoFactor: async (cookies, password) =>
    withPassword(async () => {
      const { headers } = await staffAuth.auth.api.disableTwoFactor({
        body: { password },
        headers: headersOf(cookies),
        returnHeaders: true,
      });
      return { cookies: writesOf(headers) };
    }),
  changePassword: async (cookies, input) =>
    withPassword(async () => {
      const { headers } = await staffAuth.auth.api.changePassword({
        body: { ...input, revokeOtherSessions: true },
        headers: headersOf(cookies),
        returnHeaders: true,
      });
      return { cookies: writesOf(headers) };
    }),
});

/** Set-password tokens go through the library's own store, which keeps only their hash. */
const tokenCalls = ({ auth }: StaffAuth): TokenCalls => ({
  issuePasswordToken: async (staffId, ttlSeconds) => {
    const context = await auth.$context;
    const token = randomBytes(TOKEN_BYTES).toString('base64url');
    await context.internalAdapter.createVerificationValue({
      identifier: `${RESET_PREFIX}${token}`,
      value: staffId,
      expiresAt: new Date(Date.now() + ttlSeconds * 1000),
    });
    return token;
  },
  resetPassword: async ({ token, newPassword }) => {
    const context = await auth.$context;
    const found = await context.internalAdapter.findVerificationValue(`${RESET_PREFIX}${token}`);
    if (found === null || found.expiresAt.getTime() <= Date.now()) return { kind: 'invalid' };
    const accounts = await context.internalAdapter.findAccounts(found.value);
    const hadPassword = accounts.some(
      (account) => account.providerId === 'credential' && Boolean(account.password),
    );
    try {
      await auth.api.resetPassword({ body: { token, newPassword } });
      return { kind: 'ok', staffId: found.value, hadPassword };
    } catch (error) {
      if (codeOf(error) === 'INVALID_TOKEN') return { kind: 'invalid' };
      throw error;
    }
  },
});

export const createAccountCalls = (staffAuth: StaffAuth): AccountCalls & TokenCalls => ({
  ...accountCalls(staffAuth),
  ...tokenCalls(staffAuth),
});
