import type { Background } from '../../../shared/kernel/background.ts';
import type { Clock } from '../../../shared/kernel/clock.ts';
import type { Mailer } from '../../../shared/kernel/mailer.ts';
import type { Actor } from '../../../shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../../shared/kernel/staff-context.ts';
import type {
  AuditChange,
  AuditTrail,
  RequestOrigin,
} from '../../audit/application/audit-trail.ts';
import { TwoFactorInvalidError, WrongPasswordError } from '../domain/auth-errors.ts';
import {
  WRONG_PASSWORD_PER_ACCOUNT,
  WRONG_SECRET_PER_IP,
  type SecretLimit,
} from '../domain/sign-in-limits.ts';
import type { StaffAccount } from '../domain/staff-account.ts';
import { takeAttempt, type Attempt, type FailedAttempt, type LimitUse } from './attempts.ts';
import { pausedEmails } from './pause-email.ts';
import type { AttemptStore, PasswordCheck, StaffRepository } from './ports.ts';
import { ipSubject } from './request-meta.ts';

export type SecretCheckDependencies = {
  readonly attempts: AttemptStore;
  readonly clock: Clock;
  readonly audit: AuditTrail;
  readonly staff: StaffRepository;
  readonly mailer: Mailer;
  readonly background: Background;
};

/** Who typed the secret: the member it was for (if any) and, when signed in, who is acting. */
export type SecretSource = {
  readonly origin: RequestOrigin;
  readonly member: StaffAccount | null;
  readonly actor: Actor | null;
};

/** Writes an auth event: as the member when they are signed in, else as the request. */
export const recordAuthEvent = async (
  audit: AuditTrail,
  source: SecretSource,
  change: Omit<AuditChange, 'entity' | 'entityId' | 'before'>,
) => {
  const entry = {
    ...change,
    entity: 'staff',
    // A wrong email is kept too, without the email itself.
    entityId: source.member?.id ?? 'unknown',
    before: null,
  };
  if (source.actor === null) await audit.recordAnonymousWrite(source.origin, entry);
  else await audit.recordStaffWrite({ actor: source.actor, ...source.origin }, entry);
};

const tellAboutPause = (deps: SecretCheckDependencies, member: StaffAccount) => {
  deps.background.run('signIn.pausedEmail', async () => {
    const owners = await deps.staff.listActiveOwners();
    for (const message of pausedEmails(member, owners)) await deps.mailer.send(message);
  });
};

/** Keeps the failure; a pause is recorded, and the member and the owners are told by email. */
export const failSecret = async (
  deps: SecretCheckDependencies,
  attempt: Attempt,
  source: SecretSource,
  action: string,
): Promise<FailedAttempt> => {
  const failed = await attempt.failed();
  await recordAuthEvent(deps.audit, source, { action, after: { outcome: action } });
  for (const use of failed.paused) {
    await recordAuthEvent(deps.audit, source, {
      action: 'staff.signInPaused',
      after: { limit: use.limit.name, untilReset: failed.refusal?.code === 'SIGN_IN_LOCKED' },
    });
  }
  const aboutMember = failed.paused.some((use) => use.limit.name !== WRONG_SECRET_PER_IP.name);
  if (aboutMember && source.member !== null) tellAboutPause(deps, source.member);
  return failed;
};

export const startSecretCheck = (deps: SecretCheckDependencies, uses: [LimitUse, ...LimitUse[]]) =>
  takeAttempt(deps.attempts, deps.clock, uses);

/** A signed-in member typing a secret again; the member is always known here. */
export type MemberSource = SecretSource & { readonly member: StaffAccount };

export const memberSource = (context: StaffContext, member: StaffAccount): MemberSource => ({
  origin: { ip: context.ip, requestId: context.requestId },
  member,
  actor: context.actor,
});

/** Runs the check and keeps the attempt only when the secret was wrong. */
const settle = async <T>(
  deps: SecretCheckDependencies,
  attempt: Attempt,
  source: SecretSource,
  check: () => Promise<{ readonly right: true; readonly value: T } | { readonly right: false }>,
  wrong: (failed: FailedAttempt) => Error,
  action: string,
): Promise<T> => {
  const result = await check().catch(async (error: unknown) => {
    await attempt.succeeded();
    throw error;
  });
  if (!result.right) {
    const failed = await failSecret(deps, attempt, source, action);
    throw failed.refusal ?? wrong(failed);
  }
  await attempt.succeeded();
  return result.value;
};

/**
 * The password again, to change it or two-factor. It counts with sign-in's limits on the email
 * and the address, so a signed-in browser cannot be used to guess it either.
 */
export const checkPasswordAgain = async <T extends object>(
  deps: SecretCheckDependencies,
  source: MemberSource,
  run: () => Promise<PasswordCheck<T>>,
): Promise<T> => {
  const attempt = await startSecretCheck(deps, [
    { limit: WRONG_PASSWORD_PER_ACCOUNT, subject: source.member.email },
    { limit: WRONG_SECRET_PER_IP, subject: ipSubject(source.origin) },
  ]);
  const check = async () => {
    const result = await run();
    return result.kind === 'ok'
      ? { right: true as const, value: result }
      : { right: false as const };
  };
  return settle(
    deps,
    attempt,
    source,
    check,
    () => new WrongPasswordError(),
    'staff.passwordCheckFailed',
  );
};

/** A code from the app while signed in, counted per member (or per setup) and address. */
export const checkCodeAgain = async (
  deps: SecretCheckDependencies,
  source: MemberSource,
  limit: SecretLimit,
  check: () => Promise<boolean>,
  action: string,
): Promise<void> => {
  const attempt = await startSecretCheck(deps, [
    { limit, subject: source.member.id },
    { limit: WRONG_SECRET_PER_IP, subject: ipSubject(source.origin) },
  ]);
  const run = async () =>
    (await check()) ? { right: true as const, value: null } : { right: false as const };
  const wrong = (failed: FailedAttempt) => new TwoFactorInvalidError(failed.triesLeft[0] ?? 0);
  await settle(deps, attempt, source, run, wrong, action);
};
