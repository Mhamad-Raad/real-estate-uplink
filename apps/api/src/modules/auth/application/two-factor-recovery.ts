import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { TwoFactorInvalidError, TwoFactorNotEnabledError } from '../domain/auth-errors.ts';
import { PENDING_SECRET_SECONDS } from '../domain/session-policy.ts';
import {
  USED_CODE_SECONDS,
  WRONG_CODE_PER_STAFF,
  WRONG_SETUP_CODE_PER_STAFF,
} from '../domain/sign-in-limits.ts';
import type { StaffAccount } from '../domain/staff-account.ts';
import type { AuthCookies } from './ports.ts';
import { checkCodeAgain, checkPasswordAgain, memberSource } from './secret-checks.ts';
import { manualKeyOf, record, spendCode, type TwoFactorDependencies } from './two-factor.ts';

const ensureOn = (staff: StaffAccount) => {
  if (!staff.twoFactorEnabled) throw new TwoFactorNotEnabledError();
};

/**
 * New backup codes, when the old ones are used up or were seen: the password and a fresh code
 * from the app. The old codes stop working.
 */
export const createNewBackupCodes =
  (deps: TwoFactorDependencies) =>
  async (
    cookies: AuthCookies,
    context: StaffContext,
    staff: StaffAccount,
    input: { readonly password: string; readonly code: string },
  ): Promise<readonly string[]> => {
    ensureOn(staff);
    const source = memberSource(context, staff);
    const check = () => deps.gateway.checkTotp(cookies, input.code);
    await checkCodeAgain(deps, source, WRONG_CODE_PER_STAFF, check, 'staff.twoFactorFailed');
    const fresh = await deps.marks.take(`totp:${staff.id}:${input.code}`, USED_CODE_SECONDS);
    if (!fresh) throw new TwoFactorInvalidError();
    const result = await checkPasswordAgain(deps, source, () =>
      deps.gateway.newBackupCodes(cookies, input.password),
    );
    await record(deps, source, 'staff.newBackupCodes');
    return result.backupCodes;
  };

/**
 * Moves two-factor to a new phone. The new secret waits aside; the old app keeps working until
 * a code from the new one is confirmed, so a slip never leaves the member without a way in.
 */
export const createStartReplaceTwoFactor =
  (deps: TwoFactorDependencies) =>
  async (context: StaffContext, staff: StaffAccount, password: string) => {
    ensureOn(staff);
    const source = memberSource(context, staff);
    await checkPasswordAgain(deps, source, async () =>
      (await deps.gateway.checkPassword(staff.id, password))
        ? { kind: 'ok' as const }
        : { kind: 'wrongPassword' as const },
    );
    const { totpUri } = await deps.gateway.startReplaceTotp(staff, PENDING_SECRET_SECONDS);
    await record(deps, source, 'staff.startReplaceTwoFactor');
    return { totpUri, manualKey: manualKeyOf(totpUri) };
  };

export const createConfirmReplaceTwoFactor =
  (deps: TwoFactorDependencies) =>
  async (context: StaffContext, staff: StaffAccount, code: string): Promise<void> => {
    ensureOn(staff);
    const source = memberSource(context, staff);
    const check = () => deps.gateway.confirmReplaceTotp(staff.id, code);
    await checkCodeAgain(
      deps,
      source,
      WRONG_SETUP_CODE_PER_STAFF,
      check,
      'staff.twoFactorSetupFailed',
    );
    await spendCode(deps, staff.id, code);
    // Sign-ins waiting for a code from the old app, and trusted devices, end with it.
    await deps.staff.endLinks(staff.id);
    await record(deps, source, 'staff.replaceTwoFactor');
  };
