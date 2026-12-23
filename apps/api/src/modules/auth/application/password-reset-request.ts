import { RateLimitedError } from '../../../shared/kernel/errors.ts';
import { RESET_LINK_SECONDS } from '../domain/session-policy.ts';
import {
  RESET_REQUEST_PER_ACCOUNT,
  RESET_REQUEST_PER_DEVICE,
  RESET_REQUEST_PER_IP,
} from '../domain/sign-in-limits.ts';
import { mayGetPasswordLink, normalizeEmail, type StaffAccount } from '../domain/staff-account.ts';
import { takeAttempt } from './attempts.ts';
import { takeResetEmailSlot, type ResetEmailSlot } from './member-links.ts';
import { passwordEmail } from './password-email.ts';
import type { PasswordDependencies } from './passwords.ts';
import type { AuthCookies } from './ports.ts';
import { ipSubject, type RequestMeta } from './request-meta.ts';
import { recordAuthEvent, type SecretSource } from './secret-checks.ts';
import { knownDeviceOf } from './sign-in.ts';

type NotSent = 'perEmail' | 'recentLink' | 'dailyCap';

const recordNotSent = (deps: PasswordDependencies, source: SecretSource, reason: NotSent) =>
  recordAuthEvent(deps.audit, source, {
    action: 'staff.requestPasswordReset',
    after: { outcome: 'notSent', reason },
  });

/** Per email, silently: a stranger reaching the limit must not change what anyone is told. */
const underEmailLimit = async (deps: PasswordDependencies, email: string) => {
  try {
    await deps.limiter(RESET_REQUEST_PER_ACCOUNT, email);
    return true;
  } catch (error) {
    if (error instanceof RateLimitedError) return false;
    throw error;
  }
};

/** The member's own browser: its own growing limit, and no email limit or daily cap. */
const deviceSlot = async (deps: PasswordDependencies, email: string, deviceId: string) => {
  const attempt = await takeAttempt(deps.attempts, deps.clock, [
    { limit: RESET_REQUEST_PER_DEVICE, subject: `${email}:${deviceId}` },
  ]);
  await attempt.failed();
  return { kind: 'send', giveBack: attempt.succeeded } satisfies ResetEmailSlot;
};

const sendLink = async (deps: PasswordDependencies, staff: StaffAccount, slot: ResetEmailSlot) => {
  if (slot.kind !== 'send') return slot.kind;
  try {
    const token = await deps.gateway.issuePasswordToken(staff.id, RESET_LINK_SECONDS);
    const link = deps.links.passwordPage(token);
    await deps.mailer.send(passwordEmail('reset', staff, link, RESET_LINK_SECONDS / 3600));
  } catch (error) {
    await slot.giveBack();
    throw error;
  }
  return 'sent';
};

/**
 * Sends a reset link to a real, active member's email. The answer is the same whether the email
 * belongs to anyone, whether it was sent, and the email goes out after the answer, so its
 * timing tells nothing either. Only the address limit, and a known device's own, say "wait".
 */
export const createRequestPasswordReset =
  (deps: PasswordDependencies) =>
  async (
    cookies: AuthCookies,
    input: { readonly email: string },
    meta: RequestMeta,
  ): Promise<void> => {
    const email = normalizeEmail(input.email);
    await deps.limiter(RESET_REQUEST_PER_IP, ipSubject(meta));
    const staff = await deps.staff.findByEmail(email);
    const source = { origin: meta, member: staff, actor: null };
    const device = knownDeviceOf(deps.devices, cookies, staff);
    const fromDevice = device === null ? null : await deviceSlot(deps, email, device.deviceId);
    if (fromDevice === null && !(await underEmailLimit(deps, email))) {
      await recordNotSent(deps, source, 'perEmail');
      return;
    }
    if (staff === null || !mayGetPasswordLink(staff)) return;
    deps.background.run('passwordReset.email', async () => {
      const slot = fromDevice ?? (await takeResetEmailSlot(deps, staff.id));
      const outcome = await sendLink(deps, staff, slot);
      if (outcome === 'sent') {
        const after = { outcome: 'staff.requestPasswordReset', fromKnownDevice: device !== null };
        await recordAuthEvent(deps.audit, source, { action: 'staff.requestPasswordReset', after });
      } else {
        await recordNotSent(deps, source, outcome);
      }
    });
  };
