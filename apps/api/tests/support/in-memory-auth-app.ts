import { createAuditTrail } from '../../src/modules/audit/application/audit-trail.ts';
import { createRequestPasswordReset } from '../../src/modules/auth/application/password-reset-request.ts';
import {
  createChangePassword,
  createConfirmPasswordReset,
} from '../../src/modules/auth/application/passwords.ts';
import type { AuthGateway } from '../../src/modules/auth/application/ports.ts';
import {
  createCarriesKnownDevice,
  createSignIn,
} from '../../src/modules/auth/application/sign-in.ts';
import {
  createResolveSession,
  createSignOut,
} from '../../src/modules/auth/application/staff-session.ts';
import {
  createBootstrapOwner,
  createInviteStaff,
  createSendInvite,
  createSendPasswordLink,
  createUpdateStaff,
} from '../../src/modules/auth/application/team.ts';
import {
  createConfirmReplaceTwoFactor,
  createNewBackupCodes,
  createStartReplaceTwoFactor,
} from '../../src/modules/auth/application/two-factor-recovery.ts';
import { createVerifyTwoFactor } from '../../src/modules/auth/application/two-factor-sign-in.ts';
import {
  createConfirmTwoFactor,
  createDisableTwoFactor,
  createStartTwoFactor,
} from '../../src/modules/auth/application/two-factor.ts';
import type { AuthUseCases } from '../../src/modules/auth/application/use-cases.ts';
import { createRateLimiter } from '../../src/shared/kernel/rate-limit.ts';
import {
  fixedClock,
  InMemoryStaff,
  inMemoryAttempts,
  inMemoryMarks,
  manualBackground,
  memoryMailer,
  testDevices,
  unreachableGateway,
} from './in-memory-auth.ts';
import { InMemoryAuditLog } from './in-memory-audit-log.ts';
import { inMemoryTransactions } from './in-memory-transactions.ts';

const countingLimiter = (clock: ReturnType<typeof fixedClock>) => {
  const hits = new Map<string, number>();
  return createRateLimiter(
    {
      hit: (key, windowStart) => {
        const windowed = `${key}:${String(windowStart.getTime())}`;
        hits.set(windowed, (hits.get(windowed) ?? 0) + 1);
        return Promise.resolve(hits.get(windowed) ?? 0);
      },
    },
    clock,
  );
};

/** Every auth use case on in-memory adapters, with the given gateway. */
export const inMemoryAuth = (gateway: AuthGateway = unreachableGateway()) => {
  const clock = fixedClock();
  const staff = new InMemoryStaff();
  const log = new InMemoryAuditLog();
  const audit = createAuditTrail(log, clock);
  const attempts = inMemoryAttempts(clock);
  const marks = inMemoryMarks(clock);
  const limiter = countingLimiter(clock);
  const mail = memoryMailer();
  const jobs = manualBackground();
  const { transactions } = inMemoryTransactions();
  const links = { passwordPage: (token: string) => `https://admin.example.com/p#token=${token}` };
  const base = { gateway, staff, audit, clock, mailer: mail.mailer, background: jobs.background };
  const devices = testDevices();
  const signIn = { ...base, attempts, marks, devices };
  const passwords = { ...base, attempts, marks, limiter, links, devices };
  const team = { ...base, transactions, links, limiter };
  const useCases: AuthUseCases = {
    signIn: createSignIn(signIn),
    carriesKnownDevice: createCarriesKnownDevice(devices),
    verifyTwoFactor: createVerifyTwoFactor(signIn),
    resolveSession: createResolveSession(base),
    signOut: createSignOut(base),
    startTwoFactor: createStartTwoFactor(signIn),
    confirmTwoFactor: createConfirmTwoFactor(signIn),
    disableTwoFactor: createDisableTwoFactor(signIn),
    newBackupCodes: createNewBackupCodes(signIn),
    startReplaceTwoFactor: createStartReplaceTwoFactor(signIn),
    confirmReplaceTwoFactor: createConfirmReplaceTwoFactor(signIn),
    changePassword: createChangePassword(passwords),
    requestPasswordReset: createRequestPasswordReset(passwords),
    confirmPasswordReset: createConfirmPasswordReset(passwords),
    inviteStaff: createInviteStaff(team),
    updateStaff: createUpdateStaff(team),
    sendPasswordLink: createSendPasswordLink(team),
  };
  return {
    useCases,
    bootstrapOwner: createBootstrapOwner(team),
    sendInvite: createSendInvite(team),
    staff,
    log,
    attempts,
    marks,
    devices,
    limiter,
    clock,
    mail,
    jobs,
  };
};
