import type { UseCases } from '../../src/app.ts';
import { createSetAreaArchived } from '../../src/modules/areas/application/archive-area.ts';
import {
  createListPublicAreas,
  createListStaffAreas,
} from '../../src/modules/areas/application/list-areas.ts';
import {
  createCreateArea,
  createUpdateArea,
} from '../../src/modules/areas/application/save-area.ts';
import type { BackupHealth } from '../../src/modules/backups/application/backup-health.ts';
import { createAuditTrail } from '../../src/modules/audit/application/audit-trail.ts';
import { createGetAppConfig } from '../../src/modules/settings/application/get-app-config.ts';
import {
  createGetStaffSettings,
  createUpdateSettings,
} from '../../src/modules/settings/application/staff-settings.ts';
import { city, governorate, neighbourhood, offeredCity, storedSettings } from './area-fixtures.ts';
import { InMemoryAreaRepository } from './in-memory-areas.ts';
import { InMemoryAuditLog } from './in-memory-audit-log.ts';
import { cityDirectory, InMemorySettingsRepository } from './in-memory-settings.ts';
import { inMemoryTransactions } from './in-memory-transactions.ts';
import { inMemoryMedia } from './media-use-cases.ts';
import { InMemoryIdempotencyStore } from './in-memory-idempotency-store.ts';
import { InMemoryListingStore } from './in-memory-listings.ts';
import { InMemoryPublicHouses } from './in-memory-public-houses.ts';
import { AREAS as LISTING_AREAS } from './listing-fixtures.ts';
import {
  createAssignPhotographer,
  createListHousePhotographers,
} from '../../src/modules/listings/application/assign-photographer.ts';
import { createChangeListingStatus } from '../../src/modules/listings/application/change-listing-status.ts';
import { createCreateListing } from '../../src/modules/listings/application/create-listing.ts';
import {
  createFeatureListing,
  createUnfeatureListing,
} from '../../src/modules/listings/application/feature-listing.ts';
import { createListListingHistory } from '../../src/modules/listings/application/listing-history.ts';
import {
  createGetStaffListing,
  createListingViews,
  createListPriceHistory,
  createListStaffListings,
} from '../../src/modules/listings/application/read-listings.ts';
import {
  createGetPublicListing,
  createListMapPins,
  createListSimilarListings,
  createSearchPublicListings,
} from '../../src/modules/listings/application/read-public-listings.ts';
import { createSetListingPrices } from '../../src/modules/listings/application/set-listing-prices.ts';
import { createUpdateListing } from '../../src/modules/listings/application/update-listing.ts';
import { createGetPublicTour } from '../../src/modules/tours/application/public-tour.ts';
import type { PublishedTour } from '../../src/modules/tours/domain/tour.ts';
import type { ListingUseCases } from '../../src/modules/listings/interface/http/listing-routes.ts';

/** The listings use cases on the in-memory store. */
const listingUseCases = (store: InMemoryListingStore, now: () => Date): ListingUseCases => {
  const writes = store.dependencies(now);
  const reads = store.readDependencies();
  const photographers = store.housePhotographers;
  return {
    listListings: createListStaffListings(reads),
    getListing: createGetStaffListing(reads),
    listingViews: createListingViews(store.photos),
    listPriceHistory: createListPriceHistory(reads),
    listHistory: createListListingHistory({ listings: store.listings, history: store.history }),
    createListing: createCreateListing(writes),
    updateListing: createUpdateListing(writes),
    setListingPrices: createSetListingPrices(writes),
    changeListingStatus: createChangeListingStatus(writes),
    featureListing: createFeatureListing(writes),
    unfeatureListing: createUnfeatureListing(writes),
    assignPhotographer: createAssignPhotographer({ ...writes, photographers }),
    listHousePhotographers: createListHousePhotographers({ ...writes, photographers }),
  };
};

/** Every use case on in-memory adapters, holding one governorate, city and neighbourhood. */
export const inMemoryUseCases = (now = new Date('2026-12-22T10:00:00Z')) => {
  const clock = { now: () => now };
  const log = new InMemoryAuditLog();
  const audit = createAuditTrail(log, clock);
  const { transactions } = inMemoryTransactions();
  const areas = new InMemoryAreaRepository(clock.now);
  for (const area of [governorate(), city(), neighbourhood()]) areas.seed(area);
  const settings = new InMemorySettingsRepository(storedSettings());
  const cities = cityDirectory([offeredCity()]);
  const offered = {
    isOffered: (id: string) =>
      Promise.resolve(settings.stored?.values.cityIds.includes(id) ?? false),
  };
  const inUse = new Set<string>();
  const listingStore = new InMemoryListingStore();
  for (const area of Object.values(LISTING_AREAS)) listingStore.areas.set(area.id, area);
  const usage = { isInUse: (id: string) => Promise.resolve(inUse.has(id)) };
  const writes = { areas, offeredCities: offered, usage, audit, transactions };
  const publicHouses = new InMemoryPublicHouses();
  const publicReads = publicHouses.dependencies(clock.now);
  const media = inMemoryMedia();
  const publicTours = new Map<string, PublishedTour>();
  const backups: { health: BackupHealth } = { health: { ok: true } };
  const useCases: UseCases = {
    areas: {
      listStaffAreas: createListStaffAreas(areas),
      listPublicAreas: createListPublicAreas(areas, offered),
      createArea: createCreateArea(writes),
      updateArea: createUpdateArea(writes),
      setAreaArchived: createSetAreaArchived({ ...writes, clock }),
    },
    settings: {
      getStaffSettings: createGetStaffSettings(settings),
      updateSettings: createUpdateSettings({ settings, cities, audit, transactions, clock }),
      getAppConfig: createGetAppConfig(settings, cities),
    },
    listings: listingUseCases(listingStore, clock.now),
    publicListings: {
      searchListings: createSearchPublicListings(publicReads),
      listMapPins: createListMapPins(publicReads),
      getListing: createGetPublicListing(publicReads),
      listSimilar: createListSimilarListings(publicReads),
    },
    idempotency: { store: new InMemoryIdempotencyStore(), transactions, clock },
    media: media.useCases,
    tours: media.tours,
    getPublicTour: createGetPublicTour({
      findByCode: (code) => Promise.resolve(publicTours.get(code) ?? null),
    }),
    getBackupHealth: () => Promise.resolve(backups.health),
  };
  return {
    useCases,
    areas,
    settings,
    log,
    inUse,
    listingStore,
    publicHouses,
    publicTours,
    media,
    backups,
  };
};
