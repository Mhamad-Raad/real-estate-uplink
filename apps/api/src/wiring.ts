import type { Database } from '@uplink/db';
import type { Env } from './config/env.ts';
import { createAuditTrail } from './modules/audit/application/audit-trail.ts';
import { createDrizzleAuditLog } from './modules/audit/infrastructure/drizzle-audit-log.ts';
import {
  createChangePassword,
  createConfirmPasswordReset,
  createRequestPasswordReset,
} from './modules/auth/application/passwords.ts';
import { createSignIn, createVerifyTwoFactor } from './modules/auth/application/sign-in.ts';
import { createResolveSession, createSignOut } from './modules/auth/application/staff-session.ts';
import {
  createBootstrapOwner,
  createInviteStaff,
  createUpdateStaff,
} from './modules/auth/application/team.ts';
import {
  createConfirmTwoFactor,
  createDisableTwoFactor,
  createStartTwoFactor,
} from './modules/auth/application/two-factor.ts';
import type { AuthUseCases } from './modules/auth/application/use-cases.ts';
import { createBetterAuthGateway } from './modules/auth/infrastructure/better-auth-gateway.ts';
import { createStaffAuth } from './modules/auth/infrastructure/better-auth.ts';
import { createDrizzleStaffRepository } from './modules/auth/infrastructure/drizzle-staff-repository.ts';
import { createPostgresFailureCounter } from './modules/auth/infrastructure/postgres-failure-counter.ts';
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

/** Builds the auth module on one database: adapters, then its use cases. */
export const wireAuth = ({ db, env, logger, mailer, background, clock }: WiringOptions) => {
  const { transactions, executor } = createDrizzleTransactions(db);
  const gateway = createBetterAuthGateway(
    createStaffAuth({
      db,
      secret: env.AUTH_SECRET,
      baseUrl: env.API_ORIGIN,
      secureCookies: env.NODE_ENV === 'production',
      logger,
    }),
  );
  const staff = createDrizzleStaffRepository(executor);
  const audit = createAuditTrail(createDrizzleAuditLog(executor), clock);
  const failures = createPostgresFailureCounter(db, clock);
  const limiter = createRateLimiter(createPostgresRateLimitStore(db), clock);
  // The token goes after `#`, so it never reaches a server log or a Referer header.
  const links = {
    passwordPage: (token: string) => `${env.DASHBOARD_ORIGIN}/login/password#token=${token}`,
  };
  const signIn = { gateway, staff, failures, audit, clock };
  const passwords = { gateway, staff, audit, limiter, mailer, background, links, clock };
  const team = { gateway, staff, audit, transactions, mailer, background, links };
  const twoFactor = { gateway, failures, audit, clock };
  const useCases: AuthUseCases = {
    signIn: createSignIn(signIn),
    verifyTwoFactor: createVerifyTwoFactor(signIn),
    resolveSession: createResolveSession({ gateway, staff, clock }),
    signOut: createSignOut({ gateway, staff, clock, audit }),
    startTwoFactor: createStartTwoFactor(twoFactor),
    confirmTwoFactor: createConfirmTwoFactor(twoFactor),
    disableTwoFactor: createDisableTwoFactor(twoFactor),
    changePassword: createChangePassword(passwords),
    requestPasswordReset: createRequestPasswordReset(passwords),
    confirmPasswordReset: createConfirmPasswordReset(passwords),
    inviteStaff: createInviteStaff(team),
    updateStaff: createUpdateStaff(team),
  };
  return { useCases, limiter, bootstrapOwner: createBootstrapOwner(team) };
};
