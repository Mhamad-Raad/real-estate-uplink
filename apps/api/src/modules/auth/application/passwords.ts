import type { RateLimiter } from '../../../shared/kernel/rate-limit.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import { ResetTokenInvalidError } from '../domain/auth-errors.ts';
import { RESET_LINK_SECONDS } from '../domain/session-policy.ts';
import {
  RESET_REQUEST_PER_ACCOUNT,
  RESET_REQUEST_PER_IP,
  WRONG_CODE_PER_STAFF,
  WRONG_PASSWORD_AGAIN_PER_STAFF,
  WRONG_PASSWORD_PER_ACCOUNT,
} from '../domain/sign-in-limits.ts';
import { mayGetPasswordLink, normalizeEmail, type StaffAccount } from '../domain/staff-account.ts';
import { clearAttempts } from './attempts.ts';
import { endMemberLinks, resetEmailVerdict } from './member-links.ts';
import { passwordEmail } from './password-email.ts';
import type { AuthCookies, AuthGateway, CookieWrites, PasswordLinks } from './ports.ts';
import { ipSubject, type RequestMeta } from './request-meta.ts';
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
};

const event = (action: string) => ({ action, after: { outcome: action } });

/** Needs the current password; every other session, link and waiting sign-in of the member ends. */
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
    await recordAuthEvent(deps.audit, source, event('staff.changePassword'));
    alertTeam(deps, 'password', staff);
    return result.cookies;
  };

/**
 * Sends a reset link to a real, active member's email. The answer is the same whether the email
 * belongs to anyone, and the email goes out after the answer, so its timing tells nothing either.
 * Asking again soon, or too often in a day, gets the same answer and sends nothing.
 */
export const createRequestPasswordReset =
  (deps: PasswordDependencies) =>
  async (input: { readonly email: string }, meta: RequestMeta): Promise<void> => {
    const email = normalizeEmail(input.email);
    await deps.limiter(RESET_REQUEST_PER_IP, ipSubject(meta));
    await deps.limiter(RESET_REQUEST_PER_ACCOUNT, email);
    const staff = await deps.staff.findByEmail(email);
    if (staff === null || !mayGetPasswordLink(staff)) return;
    deps.background.run('passwordReset.email', async () => {
      const source = { origin: meta, member: staff, actor: null };
      const verdict = await resetEmailVerdict(deps, staff.id);
      if (verdict !== 'send') {
        await recordAuthEvent(deps.audit, source, {
          action: 'staff.requestPasswordReset',
          after: { outcome: 'notSent', reason: verdict },
        });
        return;
      }
      const token = await deps.gateway.issuePasswordToken(staff.id, RESET_LINK_SECONDS);
      const link = deps.links.passwordPage(token);
      await deps.mailer.send(passwordEmail('reset', staff, link, RESET_LINK_SECONDS / 3600));
      await recordAuthEvent(deps.audit, source, event('staff.requestPasswordReset'));
    });
  };

/**
 * Spends the link's token and sets the new password. Every session ends, every other link
 * stops working, every known device is forgotten, and the member's sign-in pauses are lifted.
 */
export const createConfirmPasswordReset =
  (deps: PasswordDependencies) =>
  async (
    input: { readonly token: string; readonly newPassword: string },
    meta: RequestMeta,
  ): Promise<void> => {
    const result = await deps.gateway.resetPassword(input);
    if (result.kind === 'invalid') throw new ResetTokenInvalidError();
    const staff = await deps.staff.findById(result.staffId);
    await deps.staff.endSessions(result.staffId);
    await endMemberLinks(deps, result.staffId);
    await deps.staff.forgetDevices(result.staffId);
    await clearAttempts(deps.attempts, [
      { limit: WRONG_CODE_PER_STAFF, subject: result.staffId },
      { limit: WRONG_PASSWORD_AGAIN_PER_STAFF, subject: result.staffId },
      ...(staff === null ? [] : [{ limit: WRONG_PASSWORD_PER_ACCOUNT, subject: staff.email }]),
    ]);
    const source = { origin: meta, member: staff, actor: null };
    await recordAuthEvent(deps.audit, source, event('staff.resetPassword'));
  };
