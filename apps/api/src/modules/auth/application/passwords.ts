import type { RateLimiter } from '../../../shared/kernel/rate-limit.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { ResetTokenInvalidError } from '../domain/auth-errors.ts';
import {
  WRONG_CODE_PER_STAFF,
  WRONG_PASSWORD_AGAIN_PER_STAFF,
  WRONG_PASSWORD_PER_ACCOUNT,
} from '../domain/sign-in-limits.ts';
import type { StaffAccount } from '../domain/staff-account.ts';
import { clearAttempts } from './attempts.ts';
import { forgetDevicesButThis } from './device-epoch.ts';
import { endMemberLinks } from './member-links.ts';
import type {
  AuthCookies,
  AuthGateway,
  CookieWrites,
  KnownDevices,
  PasswordLinks,
} from './ports.ts';
import type { RequestMeta } from './request-meta.ts';
import {
  checkPasswordAgain,
  memberSource,
  recordAuthEvent,
  type SecretCheckDependencies,
} from './secret-checks.ts';
import { alertTeam } from './team-alerts.ts';

export type PasswordDependencies = SecretCheckDependencies & {
  readonly gateway: AuthGateway;
  readonly limiter: RateLimiter;
  readonly links: PasswordLinks;
  readonly devices: KnownDevices;
};

const event = (action: string) => ({ action, after: { outcome: action } });

/**
 * Needs the current password. Every other session, link and waiting sign-in of the member ends,
 * and every other browser is forgotten; this one stays known.
 */
export const createChangePassword =
  (deps: PasswordDependencies) =>
  async (
    cookies: AuthCookies,
    context: StaffContext,
    staff: StaffAccount,
    input: { readonly currentPassword: string; readonly newPassword: string },
  ): Promise<CookieWrites> => {
    const source = memberSource(context, staff);
    const result = await checkPasswordAgain(deps, source, () =>
      deps.gateway.changePassword(cookies, input),
    );
    await endMemberLinks(deps, staff.id);
    const device = await forgetDevicesButThis(deps, staff.id);
    await recordAuthEvent(deps.audit, source, event('staff.changePassword'));
    alertTeam(deps, 'password', staff);
    return [...result.cookies, ...device];
  };

/**
 * Spends the link's token and sets the new password. Every session ends, every other link
 * stops working, every other known device is forgotten (this browser, which holds the link,
 * becomes the known one), and the member's sign-in pauses are lifted. Resetting a password the
 * member had tells the team; an invite's first password does not.
 */
export const createConfirmPasswordReset =
  (deps: PasswordDependencies) =>
  async (
    input: { readonly token: string; readonly newPassword: string },
    meta: RequestMeta,
  ): Promise<CookieWrites> => {
    const result = await deps.gateway.resetPassword(input);
    if (result.kind === 'invalid') throw new ResetTokenInvalidError();
    const staff = await deps.staff.findById(result.staffId);
    await deps.staff.endSessions(result.staffId);
    await endMemberLinks(deps, result.staffId);
    const device = await forgetDevicesButThis(deps, result.staffId);
    await clearAttempts(deps.attempts, [
      { limit: WRONG_CODE_PER_STAFF, subject: result.staffId },
      { limit: WRONG_PASSWORD_AGAIN_PER_STAFF, subject: result.staffId },
      ...(staff === null ? [] : [{ limit: WRONG_PASSWORD_PER_ACCOUNT, subject: staff.email }]),
    ]);
    const source = { origin: meta, member: staff, actor: null };
    await recordAuthEvent(deps.audit, source, event('staff.resetPassword'));
    if (staff !== null && result.hadPassword) alertTeam(deps, 'reset', staff);
    return device;
  };
