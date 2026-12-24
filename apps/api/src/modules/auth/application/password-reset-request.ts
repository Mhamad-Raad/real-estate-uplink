import { RateLimitedError } from '../../../shared/kernel/errors.ts';
import { RESET_LINK_SECONDS } from '../domain/session-policy.ts';
import {
  RESET_REQUEST_PER_ACCOUNT,
  RESET_REQUEST_PER_DEVICE,
  RESET_REQUEST_PER_IP,
  RESET_REQUEST_PER_STAFF_DEVICES_DAY,
} from '../domain/sign-in-limits.ts';
import { isKnownDeviceOf, type KnownDevice } from '../domain/known-device.ts';
import { mayGetPasswordLink, normalizeEmail, type StaffAccount } from '../domain/staff-account.ts';
import { takeAttempt } from './attempts.ts';
import { takeResetEmailSlot, type ResetEmailSlot } from './member-links.ts';
import { passwordEmail } from './password-email.ts';
import type { PasswordDependencies } from './passwords.ts';
import type { AuthCookies } from './ports.ts';
import { ipSubject, type RequestMeta } from './request-meta.ts';
import { recordAuthEvent, type SecretSource } from './secret-checks.ts';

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

/**
 * The member's own browser: a growing limit of its own and a daily cap across their devices, and
 * none of the limits a stranger can fill. The counts stay only once the email is sent.
 */
const deviceSlot = async (
  deps: PasswordDependencies,
  member: StaffAccount,
  deviceId: string,
): Promise<ResetEmailSlot> => {
  const attempt = await takeAttempt(deps.attempts, deps.clock, [
    { limit: RESET_REQUEST_PER_DEVICE, subject: `${member.email}:${deviceId}` },
    { limit: RESET_REQUEST_PER_STAFF_DEVICES_DAY, subject: member.id },
  ]);
  return {
    kind: 'send',
    keep: async () => {
      await attempt.failed();
    },
    giveBack: attempt.succeeded,
  };
};

const sendLink = async (deps: PasswordDependencies, staff: StaffAccount, slot: ResetEmailSlot) => {
  if (slot.kind !== 'send') return slot.kind;
  try {
    const token = await deps.gateway.issuePasswordToken(staff.id, RESET_LINK_SECONDS);
    const link = deps.links.passwordPage(token);
    await deps.mailer.send(passwordEmail('reset', staff, link, RESET_LINK_SECONDS / 3600));
  } catch (error) {
    try {
      await slot.giveBack();
    } catch (undone) {
      throw new AggregateError([error, undone], 'The reset email failed and its slot was kept', {
        cause: undone,
      });
    }
    throw error;
  }
  await slot.keep();
  return 'sent';
};

/**
 * The signature alone says whether the browser may be the member's own; only then is the member
 * looked up before the address limit, which a known device of theirs skips.
 */
const lookUp = async (
  deps: PasswordDependencies,
  cookies: AuthCookies,
  email: string,
  meta: RequestMeta,
) => {
  const signed = deps.devices.read(cookies);
  if (signed === null) await deps.limiter(RESET_REQUEST_PER_IP, ipSubject(meta));
  const staff = await deps.staff.findByEmail(email);
  const device: KnownDevice | null = isKnownDeviceOf(signed, staff) ? signed : null;
  if (signed !== null && device === null) await deps.limiter(RESET_REQUEST_PER_IP, ipSubject(meta));
  return { staff, device };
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
    const { staff, device } = await lookUp(deps, cookies, email, meta);
    const source = { origin: meta, member: staff, actor: null };
    const member = staff !== null && mayGetPasswordLink(staff) ? staff : null;
    const fromDevice =
      device === null || member === null ? null : await deviceSlot(deps, member, device.deviceId);
    if (fromDevice === null && !(await underEmailLimit(deps, email))) {
      await recordNotSent(deps, source, 'perEmail');
      return;
    }
    if (member === null) return;
    deps.background.run('passwordReset.email', async () => {
      const slot = fromDevice ?? (await takeResetEmailSlot(deps, member.id));
      const outcome = await sendLink(deps, member, slot);
      if (outcome === 'sent') {
        const after = { outcome: 'staff.requestPasswordReset', fromKnownDevice: device !== null };
        await recordAuthEvent(deps.audit, source, { action: 'staff.requestPasswordReset', after });
      } else {
        await recordNotSent(deps, source, outcome);
      }
    });
  };
