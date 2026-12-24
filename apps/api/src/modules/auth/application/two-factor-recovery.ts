import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { TwoFactorNotEnabledError, WrongPasswordError } from '../domain/auth-errors.ts';
import { PENDING_SECRET_SECONDS } from '../domain/session-policy.ts';
import { USED_CODE_SECONDS, WRONG_SETUP_CODE_PER_STAFF } from '../domain/sign-in-limits.ts';
import type { StaffAccount } from '../domain/staff-account.ts';
import { endMemberLinks } from './member-links.ts';
import { forgetDevicesButThis } from './device-epoch.ts';
import type { AuthCookies, CookieWrites } from './ports.ts';
import {
  checkCodeAgain,
  checkPasswordAgain,
  memberSource,
  type MemberSource,
} from './secret-checks.ts';
import { alertTeam } from './team-alerts.ts';
import { manualKeyOf, record, spendCode, type TwoFactorDependencies } from './two-factor.ts';

/** A code the member has now: from the app, or one of their backup codes. */
export type CurrentCode = { readonly method: 'totp' | 'backup'; readonly code: string };

const ensureOn = (staff: StaffAccount) => {
  if (!staff.twoFactorEnabled) throw new TwoFactorNotEnabledError();
};

const checkPassword = (deps: TwoFactorDependencies, source: MemberSource, password: string) =>
  checkPasswordAgain(deps, source, async () =>
    (await deps.gateway.checkPassword(source.member.id, password))
      ? { kind: 'ok' as const }
      : { kind: 'wrongPassword' as const },
  );

/**
 * Checked after the password, on the growing setup-code limit: a slip here must not lock the
 * member's sign-in. An app code works once; a backup code is spent.
 */
const checkCurrentCode = async (
  deps: TwoFactorDependencies,
  cookies: AuthCookies,
  source: MemberSource,
  input: CurrentCode,
) => {
  const check =
    input.method === 'totp'
      ? async () =>
          (await deps.gateway.checkTotp(cookies, input.code)) &&
          deps.marks.take(`totp:${source.member.id}:${input.code}`, USED_CODE_SECONDS)
      : () => deps.gateway.spendBackupCode(cookies, input.code);
  await checkCodeAgain(deps, source, WRONG_SETUP_CODE_PER_STAFF, check, 'staff.twoFactorFailed');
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
    await checkPassword(deps, source, input.password);
    await checkCurrentCode(deps, cookies, source, { method: 'totp', code: input.code });
    const result = await deps.gateway.newBackupCodes(cookies, input.password);
    // Only when the password changed between the two checks.
    if (result.kind === 'wrongPassword') throw new WrongPasswordError();
    await record(deps, source, 'staff.newBackupCodes');
    alertTeam(deps, 'backupCodes', staff);
    return result.backupCodes;
  };

/**
 * Moves two-factor to a new phone: the password and a current code (a backup code when the old
 * phone is gone). The new secret waits aside; the old app keeps working until a code from the
 * new one is confirmed, so a slip never leaves the member without a way in.
 */
export const createStartReplaceTwoFactor =
  (deps: TwoFactorDependencies) =>
  async (
    cookies: AuthCookies,
    context: StaffContext,
    staff: StaffAccount,
    input: CurrentCode & { readonly password: string },
  ) => {
    ensureOn(staff);
    const source = memberSource(context, staff);
    await checkPassword(deps, source, input.password);
    await checkCurrentCode(deps, cookies, source, input);
    const { totpUri } = await deps.gateway.startReplaceTotp(staff, PENDING_SECRET_SECONDS);
    await record(deps, source, 'staff.startReplaceTwoFactor');
    return { totpUri, manualKey: manualKeyOf(totpUri) };
  };

/**
 * Swaps in the new phone. Every other session and browser of the member is forgotten, since
 * the old phone may be in someone else's hands; this session and browser stay.
 */
export const createConfirmReplaceTwoFactor =
  (deps: TwoFactorDependencies) =>
  async (
    context: StaffContext,
    staff: StaffAccount,
    input: { readonly code: string; readonly currentSessionId: string },
  ): Promise<CookieWrites> => {
    const { code } = input;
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
    await endMemberLinks(deps, staff.id);
    await deps.staff.endOtherSessions(staff.id, input.currentSessionId);
    const device = await forgetDevicesButThis(deps, staff.id);
    await record(deps, source, 'staff.replaceTwoFactor');
    alertTeam(deps, 'twoFactorMoved', staff);
    return device;
  };
