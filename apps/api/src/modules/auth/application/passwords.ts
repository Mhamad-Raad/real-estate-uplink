import type { Background } from '../../../shared/kernel/background.ts';
import type { Clock } from '../../../shared/kernel/clock.ts';
import type { Mailer } from '../../../shared/kernel/mailer.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type { AuditTrail } from '../../audit/application/audit-trail.ts';
import { ResetTokenInvalidError, WrongPasswordError } from '../domain/auth-errors.ts';
import { RESET_LINK_SECONDS } from '../domain/session-policy.ts';
import { RESET_REQUEST_PER_ACCOUNT, RESET_REQUEST_PER_IP } from '../domain/sign-in-limits.ts';
import { normalizeEmail } from '../domain/staff-account.ts';
import type { RateLimiter } from '../../../shared/kernel/rate-limit.ts';
import { passwordEmail } from './password-email.ts';
import type {
  AuthCookies,
  AuthGateway,
  CookieWrites,
  PasswordLinks,
  StaffRepository,
} from './ports.ts';
import { ipSubject, type RequestMeta } from './request-meta.ts';

export type PasswordDependencies = {
  readonly gateway: AuthGateway;
  readonly staff: StaffRepository;
  readonly audit: AuditTrail;
  readonly limiter: RateLimiter;
  readonly mailer: Mailer;
  readonly background: Background;
  readonly links: PasswordLinks;
  readonly clock: Clock;
};

const passwordAudit = (action: string, staffId: string) => ({
  action,
  entity: 'staff',
  entityId: staffId,
  before: null,
  after: { outcome: action },
});

/** Needs the current password; every other session of the member ends. */
export const createChangePassword =
  (deps: PasswordDependencies) =>
  async (
    cookies: AuthCookies,
    context: StaffContext,
    input: { readonly currentPassword: string; readonly newPassword: string },
  ): Promise<CookieWrites> => {
    const result = await deps.gateway.changePassword(cookies, input);
    if (result.kind === 'wrongPassword') throw new WrongPasswordError();
    await deps.audit.recordStaffWrite(
      context,
      passwordAudit('staff.changePassword', context.actor.id),
    );
    return result.cookies;
  };

/**
 * Sends a reset link to an active member's email. The answer is the same whether the email
 * belongs to anyone, and the email goes out after the answer, so its timing tells nothing either.
 */
export const createRequestPasswordReset =
  (deps: PasswordDependencies) =>
  async (input: { readonly email: string }, meta: RequestMeta): Promise<void> => {
    const email = normalizeEmail(input.email);
    await deps.limiter(RESET_REQUEST_PER_IP, ipSubject(meta));
    await deps.limiter(RESET_REQUEST_PER_ACCOUNT, email);
    const staff = await deps.staff.findByEmail(email);
    if (!staff?.isActive) return;
    deps.background.run('passwordReset.email', async () => {
      const token = await deps.gateway.issuePasswordToken(staff.id, RESET_LINK_SECONDS);
      const link = deps.links.passwordPage(token);
      await deps.mailer.send(passwordEmail('reset', staff, link, RESET_LINK_SECONDS / 3600));
      await deps.audit.recordAnonymousWrite(
        meta,
        passwordAudit('staff.requestPasswordReset', staff.id),
      );
    });
  };

/** Spends the link's token, sets the new password and ends every session of the member. */
export const createConfirmPasswordReset =
  (deps: PasswordDependencies) =>
  async (
    input: { readonly token: string; readonly newPassword: string },
    meta: RequestMeta,
  ): Promise<void> => {
    const result = await deps.gateway.resetPassword(input);
    if (result.kind === 'invalid') throw new ResetTokenInvalidError();
    await deps.audit.recordAnonymousWrite(
      meta,
      passwordAudit('staff.resetPassword', result.staffId),
    );
  };
