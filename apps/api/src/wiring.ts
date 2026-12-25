import type { Database } from '@uplink/db';
import type { PgBoss } from 'pg-boss';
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
import {
  type MediaDependencies,
  createMediaUseCases,
  createMediaWorkerJobs,
} from './modules/media/application/media-use-cases.ts';
import { createDrizzleMediaListings } from './modules/media/infrastructure/drizzle-media-listings.ts';
import { createDrizzleMediaRepository } from './modules/media/infrastructure/drizzle-media-repository.ts';
import { createPgBossMediaJobs } from './modules/media/infrastructure/pg-boss-media-jobs.ts';
import { createSharpImageProcessor } from './modules/media/infrastructure/sharp-image-processor.ts';
import {
  createS3Client,
  createS3MediaFiles,
  createS3UploadStorage,
  type S3Settings,
} from './modules/media/infrastructure/s3-media-storage.ts';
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

export type MediaStorageEnv = Pick<
  Env,
  | 'S3_ENDPOINT'
  | 'S3_REGION'
  | 'S3_ACCESS_KEY_ID'
  | 'S3_SECRET_ACCESS_KEY'
  | 'MEDIA_PUBLIC_BUCKET'
  | 'MEDIA_PRIVATE_BUCKET'
>;

export const s3SettingsOf = (env: MediaStorageEnv): S3Settings => ({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION,
  accessKeyId: env.S3_ACCESS_KEY_ID,
  secretAccessKey: env.S3_SECRET_ACCESS_KEY,
  publicBucket: env.MEDIA_PUBLIC_BUCKET,
  privateBucket: env.MEDIA_PRIVATE_BUCKET,
});

export type MediaWiringOptions = {
  readonly db: Database;
  readonly env: MediaStorageEnv;
  readonly boss: PgBoss;
  readonly background: Background;
  readonly clock: Clock;
};

/**
 * The media module's adapters on one database: rows, audit entries and queued jobs share the
 * open transaction, so a job is sent only when its write commits.
 */
export const wireMediaDependencies = (options: MediaWiringOptions): MediaDependencies => {
  const { db, env, boss, background, clock } = options;
  const { transactions, executor } = createDrizzleTransactions(db);
  const settings = s3SettingsOf(env);
  const client = createS3Client(settings);
  return {
    media: createDrizzleMediaRepository(executor),
    listings: createDrizzleMediaListings(executor),
    storage: createS3UploadStorage(client, settings),
    files: createS3MediaFiles(client, settings),
    jobs: createPgBossMediaJobs(boss, executor),
    audit: createAuditTrail(createDrizzleAuditLog(executor), clock),
    transactions,
    clock,
    background,
  };
};

export const wireMedia = (options: MediaWiringOptions) =>
  createMediaUseCases(wireMediaDependencies(options));

/** The worker's media jobs: the same adapters, and sharp for the images. */
export const wireMediaWorker = (options: MediaWiringOptions & { readonly logger: Logger }) =>
  createMediaWorkerJobs({
    ...wireMediaDependencies(options),
    images: createSharpImageProcessor(),
    logger: options.logger,
  });
