import { assertNever } from '../../../shared/kernel/assert-never.ts';
import type { Clock } from '../../../shared/kernel/clock.ts';
import { ForbiddenError } from '../../../shared/kernel/errors.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import {
  TwoFactorAlreadyEnabledError,
  TwoFactorInvalidError,
  TwoFactorNotEnabledError,
  WrongPasswordError,
} from '../domain/auth-errors.ts';
import { WRONG_SETUP_CODE_PER_STAFF } from '../domain/sign-in-limits.ts';
import { mustUseTwoFactor } from '../domain/two-factor-policy.ts';
import type { StaffAccount } from '../domain/staff-account.ts';
import { ensureBelowFailureLimits, recordFailures, type FailureLimit } from './failure-limits.ts';
import type { AuthCookies, AuthGateway, CookieWrites, FailureCounter } from './ports.ts';

export type TwoFactorDependencies = {
  readonly gateway: AuthGateway;
  readonly failures: FailureCounter;
  readonly audit: AuditTrail;
  readonly clock: Clock;
};

export type TwoFactorSetup = {
  readonly totpUri: string;
  readonly manualKey: string;
  readonly backupCodes: readonly string[];
};

/** The secret inside the `otpauth://` link, for typing into an app by hand. */
const manualKeyOf = (totpUri: string) => new URL(totpUri).searchParams.get('secret') ?? '';

const twoFactorAudit = (context: StaffContext, enabled: boolean) => ({
  action: enabled ? 'staff.enableTwoFactor' : 'staff.disableTwoFactor',
  entity: 'staff',
  entityId: context.actor.id,
  before: { twoFactorEnabled: !enabled },
  after: { twoFactorEnabled: enabled },
});

/**
 * Starts two-factor: a new secret and backup codes, shown once. It only counts once a code from
 * the app is confirmed. Needs the password again, so an open laptop is not enough.
 */
export const createStartTwoFactor =
  (deps: TwoFactorDependencies) =>
  async (cookies: AuthCookies, staff: StaffAccount, password: string): Promise<TwoFactorSetup> => {
    if (staff.twoFactorEnabled) throw new TwoFactorAlreadyEnabledError();
    const result = await deps.gateway.startTwoFactor(cookies, password);
    switch (result.kind) {
      case 'wrongPassword':
        throw new WrongPasswordError();
      case 'alreadyEnabled':
        throw new TwoFactorAlreadyEnabledError();
      case 'started':
        return {
          totpUri: result.totpUri,
          manualKey: manualKeyOf(result.totpUri),
          backupCodes: result.backupCodes,
        };
      default:
        return assertNever(result);
    }
  };

export const createConfirmTwoFactor =
  (deps: TwoFactorDependencies) =>
  async (cookies: AuthCookies, context: StaffContext, code: string): Promise<CookieWrites> => {
    const limits: [FailureLimit] = [
      { rule: WRONG_SETUP_CODE_PER_STAFF, subject: context.actor.id },
    ];
    await ensureBelowFailureLimits(deps.failures, deps.clock, limits);
    const result = await deps.gateway.confirmTwoFactor(cookies, code);
    if (result.kind === 'invalid') {
      throw new TwoFactorInvalidError(await recordFailures(deps.failures, deps.clock, limits));
    }
    await deps.audit.recordStaffWrite(context, twoFactorAudit(context, true));
    return result.cookies;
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
    const result = await deps.gateway.disableTwoFactor(cookies, password);
    if (result.kind === 'wrongPassword') throw new WrongPasswordError();
    await deps.audit.recordStaffWrite(context, twoFactorAudit(context, false));
    return result.cookies;
  };
