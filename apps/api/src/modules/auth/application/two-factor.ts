import { ForbiddenError } from '../../../shared/kernel/errors.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { TwoFactorAlreadyEnabledError, TwoFactorNotEnabledError } from '../domain/auth-errors.ts';
import { USED_CODE_SECONDS, WRONG_SETUP_CODE_PER_STAFF } from '../domain/sign-in-limits.ts';
import type { StaffAccount } from '../domain/staff-account.ts';
import { mustUseTwoFactor } from '../domain/two-factor-policy.ts';
import { endMemberLinks } from './member-links.ts';
import type { AuthCookies, AuthGateway, CookieWrites, KnownDevices } from './ports.ts';
import {
  checkCodeAgain,
  checkPasswordAgain,
  memberSource,
  recordAuthEvent,
  type MemberSource,
  type SecretCheckDependencies,
} from './secret-checks.ts';
import { alertTeam } from './team-alerts.ts';

export type TwoFactorDependencies = SecretCheckDependencies & {
  readonly gateway: AuthGateway;
  readonly devices: KnownDevices;
};

export type TwoFactorSetup = {
  readonly totpUri: string;
  readonly manualKey: string;
  readonly backupCodes: readonly string[];
};

/** The secret inside the `otpauth://` link, for typing into an app by hand. */
export const manualKeyOf = (totpUri: string) => new URL(totpUri).searchParams.get('secret') ?? '';

export const record = (deps: TwoFactorDependencies, source: MemberSource, action: string) =>
  recordAuthEvent(deps.audit, source, { action, after: { outcome: action } });

/** A code that worked is spent for its lifetime, so it cannot then sign anyone in. */
export const spendCode = async (deps: TwoFactorDependencies, staffId: string, code: string) => {
  await deps.marks.take(`totp:${staffId}:${code}`, USED_CODE_SECONDS);
};

/**
 * Starts two-factor: a new secret and backup codes, shown once. It only counts once a code from
 * the app is confirmed. Needs the password again, so an open laptop is not enough.
 */
export const createStartTwoFactor =
  (deps: TwoFactorDependencies) =>
  async (
    cookies: AuthCookies,
    context: StaffContext,
    staff: StaffAccount,
    password: string,
  ): Promise<TwoFactorSetup> => {
    if (staff.twoFactorEnabled) throw new TwoFactorAlreadyEnabledError();
    const source = memberSource(context, staff);
    const result = await checkPasswordAgain(deps, source, async () => {
      const started = await deps.gateway.startTwoFactor(cookies, password);
      if (started.kind === 'alreadyEnabled') throw new TwoFactorAlreadyEnabledError();
      return started.kind === 'wrongPassword' ? started : { ...started, kind: 'ok' as const };
    });
    await record(deps, source, 'staff.startTwoFactor');
    return {
      totpUri: result.totpUri,
      manualKey: manualKeyOf(result.totpUri),
      backupCodes: result.backupCodes,
    };
  };

export const createConfirmTwoFactor =
  (deps: TwoFactorDependencies) =>
  async (
    cookies: AuthCookies,
    context: StaffContext,
    staff: StaffAccount,
    code: string,
  ): Promise<CookieWrites> => {
    if (staff.twoFactorEnabled) throw new TwoFactorAlreadyEnabledError();
    const source = memberSource(context, staff);
    let cookieWrites: CookieWrites = [];
    const confirm = async () => {
      const result = await deps.gateway.confirmTwoFactor(cookies, code);
      if (result.kind === 'ok') cookieWrites = result.cookies;
      return result.kind === 'ok';
    };
    await checkCodeAgain(
      deps,
      source,
      WRONG_SETUP_CODE_PER_STAFF,
      confirm,
      'staff.twoFactorSetupFailed',
    );
    await spendCode(deps, staff.id, code);
    await recordAuthEvent(deps.audit, source, {
      action: 'staff.enableTwoFactor',
      after: { twoFactorEnabled: true },
    });
    return cookieWrites;
  };

/** Owners and admins must keep two-factor on (PLAN §7); the others may turn it off. */
export const createDisableTwoFactor =
  (deps: TwoFactorDependencies) =>
  async (
    cookies: AuthCookies,
    context: StaffContext,
    staff: StaffAccount,
    password: string,
  ): Promise<CookieWrites> => {
    if (mustUseTwoFactor(staff.role)) throw new ForbiddenError('staff.disableTwoFactor');
    if (!staff.twoFactorEnabled) throw new TwoFactorNotEnabledError();
    const source = memberSource(context, staff);
    const result = await checkPasswordAgain(deps, source, () =>
      deps.gateway.disableTwoFactor(cookies, password),
    );
    await endMemberLinks(deps, staff.id);
    await recordAuthEvent(deps.audit, source, {
      action: 'staff.disableTwoFactor',
      after: { twoFactorEnabled: false },
    });
    alertTeam(deps, 'twoFactorOff', staff);
    return result.cookies;
  };
