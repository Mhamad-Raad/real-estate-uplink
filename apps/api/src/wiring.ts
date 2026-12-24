import type { Database } from '@uplink/db';
import type { Env } from './config/env.ts';
import { createAuditTrail } from './modules/audit/application/audit-trail.ts';
import { createDrizzleAuditLog } from './modules/audit/infrastructure/drizzle-audit-log.ts';
import { createRequestPasswordReset } from './modules/auth/application/password-reset-request.ts';
import {
  createChangePassword,
  createConfirmPasswordReset,
} from './modules/auth/application/passwords.ts';
import { createCarriesKnownDevice, createSignIn } from './modules/auth/application/sign-in.ts';
import { createResolveSession, createSignOut } from './modules/auth/application/staff-session.ts';
import {
  createBootstrapOwner,
  createInviteStaff,
  createSendInvite,
  createSendPasswordLink,
  createUpdateStaff,
} from './modules/auth/application/team.ts';
import {
  createConfirmReplaceTwoFactor,
  createNewBackupCodes,
  createStartReplaceTwoFactor,
} from './modules/auth/application/two-factor-recovery.ts';
import { createVerifyTwoFactor } from './modules/auth/application/two-factor-sign-in.ts';
import {
  createConfirmTwoFactor,
  createDisableTwoFactor,
  createStartTwoFactor,
} from './modules/auth/application/two-factor.ts';
import type { AuthUseCases, OwnerBootstrap } from './modules/auth/application/use-cases.ts';
import { createBetterAuthGateway } from './modules/auth/infrastructure/better-auth-gateway.ts';
import { createStaffAuth } from './modules/auth/infrastructure/better-auth.ts';
import { createDrizzleStaffRepository } from './modules/auth/infrastructure/drizzle-staff-repository.ts';
import { createKnownDeviceCookies } from './modules/auth/infrastructure/known-device-cookie.ts';
import { createPostgresAttemptStore } from './modules/auth/infrastructure/postgres-attempt-store.ts';
import { createPostgresOneUseMarks } from './modules/auth/infrastructure/postgres-one-use-marks.ts';
import { createDrizzleTransactions } from './shared/infrastructure/drizzle-transactions.ts';
import { createPostgresRateLimitStore } from './shared/infrastructure/postgres-rate-limit-store.ts';
import type { Background } from './shared/kernel/background.ts';
import type { Clock } from './shared/kernel/clock.ts';
import type { Logger } from './shared/kernel/logger.ts';
import type { Mailer } from './shared/kernel/mailer.ts';
import { createRateLimiter } from './shared/kernel/rate-limit.ts';

export type WiringOptions = {
  readonly db: Database;
  readonly env: Pick<Env, 'NODE_ENV' | 'AUTH_SECRET' | 'API_ORIGIN' | 'DASHBOARD_ORIGIN'>;
  readonly logger: Logger;
  readonly mailer: Mailer;
  readonly background: Background;
  readonly clock: Clock;
};

const wireGateway = ({ db, env, logger }: WiringOptions) =>
  createBetterAuthGateway(
    createStaffAuth({
      db,
      secret: env.AUTH_SECRET,
      baseUrl: env.API_ORIGIN,
      secureCookies: env.NODE_ENV === 'production',
      logger,
    }),
    db,
  );

/** Builds the auth module on one database: adapters, then its use cases. */
export const wireAuth = (options: WiringOptions) => {
  const { db, env, mailer, background, clock } = options;
  const { transactions, executor } = createDrizzleTransactions(db);
  const secureCookies = env.NODE_ENV === 'production';
  const gateway = wireGateway(options);
  const devices = createKnownDeviceCookies({ secret: env.AUTH_SECRET, secureCookies });
  const staff = createDrizzleStaffRepository(executor);
  const audit = createAuditTrail(createDrizzleAuditLog(executor), clock);
  const attempts = createPostgresAttemptStore(db, clock);
  const marks = createPostgresOneUseMarks(db, clock);
  const limiter = createRateLimiter(createPostgresRateLimitStore(db), clock);
  // The token goes after `#`, so it never reaches a server log or a Referer header.
  const links = {
    passwordPage: (token: string) => `${env.DASHBOARD_ORIGIN}/login/password#token=${token}`,
  };
  const checks = { attempts, marks, clock, audit, staff, mailer, background };
  const signIn = { ...checks, gateway, devices };
  const passwords = { ...checks, gateway, limiter, links, devices };
  const team = { gateway, staff, audit, transactions, mailer, background, links, limiter };
  const useCases: AuthUseCases = {
    signIn: createSignIn(signIn),
    carriesKnownDevice: createCarriesKnownDevice(devices),
    verifyTwoFactor: createVerifyTwoFactor(signIn),
    resolveSession: createResolveSession({ gateway, staff, clock }),
    signOut: createSignOut({ gateway, staff, clock, audit }),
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
  const owner: OwnerBootstrap = {
    bootstrapOwner: createBootstrapOwner(team),
    sendInvite: createSendInvite(team),
  };
  return { useCases, limiter, owner };
};
