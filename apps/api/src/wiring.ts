import type { Database } from '@uplink/db';
import {
  createAssignPhotographer,
  createListHousePhotographers,
} from './modules/listings/application/assign-photographer.ts';
import { createChangeListingStatus } from './modules/listings/application/change-listing-status.ts';
import { createCreateListing } from './modules/listings/application/create-listing.ts';
import {
  createFeatureListing,
  createUnfeatureListing,
} from './modules/listings/application/feature-listing.ts';
import {
  createGetStaffListing,
  createListingViews,
  createListPriceHistory,
  createListStaffListings,
} from './modules/listings/application/read-listings.ts';
import {
  createGetPublicListing,
  createListMapPins,
  createListSimilarListings,
  createSearchPublicListings,
} from './modules/listings/application/read-public-listings.ts';
import { createSetListingPrices } from './modules/listings/application/set-listing-prices.ts';
import { createUpdateListing } from './modules/listings/application/update-listing.ts';
import { createDrizzleHousePhotographers } from './modules/listings/infrastructure/drizzle-house-photographers.ts';
import { createDrizzleListingAreas } from './modules/listings/infrastructure/drizzle-listing-areas.ts';
import { createDrizzleListingPhotos } from './modules/listings/infrastructure/drizzle-listing-photos.ts';
import { createDrizzleListingRepository } from './modules/listings/infrastructure/drizzle-listing-repository.ts';
import { createDrizzleListingSearch } from './modules/listings/infrastructure/drizzle-listing-search.ts';
import { createDrizzlePriceHistory } from './modules/listings/infrastructure/drizzle-price-history.ts';
import { createDrizzlePublicHouses } from './modules/listings/infrastructure/drizzle-public-houses.ts';
import { createSettingsExchangeRate } from './modules/listings/infrastructure/settings-exchange-rate.ts';
import { createBootstrapSettings } from './modules/settings/application/bootstrap-settings.ts';
import { createAreasCityDirectory } from './modules/settings/infrastructure/areas-city-directory.ts';
import { createDrizzleSettingsRepository } from './modules/settings/infrastructure/drizzle-settings-repository.ts';
import type { AuditTrail } from './modules/audit/application/audit-trail.ts';
import type { Transactions } from './shared/kernel/transactions.ts';
import type { Executor } from './shared/infrastructure/drizzle-transactions.ts';
import type { ListingUseCases } from './modules/listings/interface/http/listing-routes.ts';
import type { PublicListingUseCases } from './modules/listings/interface/http/public-listing-routes.ts';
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
  readonly env: Pick<Env, 'NODE_ENV' | 'AUTH_SECRET' | 'DASHBOARD_ORIGIN'>;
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
      baseUrl: env.DASHBOARD_ORIGIN,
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

/** What the `bootstrap-settings` script needs on a new database. */
export const wireSettingsBootstrap = (db: Database, clock: Clock) => {
  const { transactions, executor } = createDrizzleTransactions(db);
  const cities = createAreasCityDirectory(executor);
  return {
    listReadyCities: cities.allReadyCities,
    bootstrapSettings: createBootstrapSettings({
      settings: createDrizzleSettingsRepository(executor),
      cities,
      audit: createAuditTrail(createDrizzleAuditLog(executor), clock),
      transactions,
      clock,
    }),
  };
};

export type ModuleWiring = {
  readonly executor: () => Executor;
  readonly transactions: Transactions;
  readonly audit: AuditTrail;
  readonly clock: Clock;
};

/** The listings use cases: writes lock the area, then write the house, history and audit. */
export const createListingUseCases = (wiring: ModuleWiring): ListingUseCases => {
  const { executor } = wiring;
  const listings = createDrizzleListingRepository(executor);
  const priceHistory = createDrizzlePriceHistory(executor);
  const writes = {
    ...wiring,
    listings,
    areas: createDrizzleListingAreas(executor),
    priceHistory,
    exchangeRate: createSettingsExchangeRate(executor),
  };
  const photos = createDrizzleListingPhotos(executor);
  const photographers = createDrizzleHousePhotographers(executor);
  const reads = { listings, search: createDrizzleListingSearch(executor), priceHistory };
  return {
    listListings: createListStaffListings(reads),
    getListing: createGetStaffListing(reads),
    listingViews: createListingViews(photos),
    listPriceHistory: createListPriceHistory(reads),
    createListing: createCreateListing(writes),
    updateListing: createUpdateListing(writes),
    setListingPrices: createSetListingPrices(writes),
    changeListingStatus: createChangeListingStatus(writes),
    featureListing: createFeatureListing(writes),
    unfeatureListing: createUnfeatureListing(writes),
    assignPhotographer: createAssignPhotographer({ ...writes, photographers }),
    listHousePhotographers: createListHousePhotographers({ listings, photographers }),
  };
};

/** What customers read of houses: its own adapter, which selects no private column. */
export const createPublicListingUseCases = ({
  executor,
  clock,
}: Pick<ModuleWiring, 'executor' | 'clock'>): PublicListingUseCases => {
  const reads = {
    houses: createDrizzlePublicHouses(executor),
    exchangeRate: createSettingsExchangeRate(executor),
    clock,
  };
  return {
    searchListings: createSearchPublicListings(reads),
    listMapPins: createListMapPins(reads),
    getListing: createGetPublicListing(reads),
    listSimilar: createListSimilarListings(reads),
  };
};
