import type { AppConfig, StaffSettings } from '../settings.ts';
import type { StaffArea } from '../area.ts';
import type { StaffHomeSection } from '../home.ts';
import type { StaffLead } from '../lead.ts';
import type { StaffListing } from '../listing/listing-staff.ts';
import type { ActivityEntry, StaffMember } from '../staff.ts';
import type { StaffSubmission } from '../submission.ts';
import type { StaffTour } from '../tour/staff-tour.ts';
import { sampleActivity, sampleHomeSections } from './activity.ts';
import { SAMPLE_CITY_KEYS, sampleAreaId, sampleAreas, sampleCities } from './areas.ts';
import { ERBIL_LISTINGS } from './erbil-listings.ts';
import { type ListingRow, listingFromRow, sampleListingId } from './listing-rows.ts';
import { sampleTour } from './media.ts';
import { type PrivateSampleHouse, privateHouseRecords } from './private-houses.ts';
import { sampleLeads, sampleSubmissions, sampleTeam } from './people.ts';
import { daysBefore, sampleId } from './random.ts';
import { SLEMANI_LISTINGS } from './slemani-listings.ts';

export {
  SAMPLE_DOORS,
  SAMPLE_OVEN,
  SAMPLE_TOUR_FILES,
  SAMPLE_TOUR_LEVEL,
  SAMPLE_TOUR_ROOMS,
  type SampleTourRoom,
  samplePhoto,
  sampleRoomTiles,
  sampleTourFile,
} from './media.ts';
export {
  type PrivateHouseFacts,
  type PrivateSampleHouse,
  PRIVATE_HOUSE_KEY,
  privateHouseFactsSchema,
  privateSampleHouseSchema,
} from './private-houses.ts';
export {
  privatePhotoPath,
  privatePhotoUrl,
  SAMPLE_MEDIA_ORIGIN,
  SAMPLE_PHOTO_FILES,
  type SamplePhotoFile,
  samplePhotoFile,
} from './photo-urls.ts';
export { sampleAreaId } from './areas.ts';
export { sampleCode, sampleListingId } from './listing-rows.ts';
export { intBetween, pick, sampleId, seededRandom, seedFrom, type Random } from './random.ts';

/** The day the samples were written. Tests use it so dates never move. */
export const SAMPLE_EPOCH = new Date('2026-12-20T09:00:00.000Z');
export const SAMPLE_USD_TO_IQD = 1_500;

export type Samples = {
  readonly areas: StaffArea[];
  readonly listings: StaffListing[];
  readonly tours: StaffTour[];
  readonly hotScores: Map<string, number>;
  readonly homeSections: StaffHomeSection[];
  readonly team: StaffMember[];
  readonly leads: StaffLead[];
  readonly submissions: StaffSubmission[];
  readonly activity: ActivityEntry[];
  readonly settings: StaffSettings;
  readonly appConfig: AppConfig;
};

const sampleSettings = (now: Date, updatedBy: string): StaffSettings => ({
  contact: {
    phone: '+9647500000100',
    whatsapp: '+9647500000101',
    email: 'hello.sample@example.com',
  },
  minSupportedVersion: { ios: '0.1.0', android: '0.1.0' },
  usdToIqd: SAMPLE_USD_TO_IQD,
  usdToIqdUpdatedAt: daysBefore(now, 2),
  usdToIqdUpdatedBy: updatedBy,
  featureFlags: {},
  cityIds: SAMPLE_CITY_KEYS.map(sampleAreaId),
  version: 1,
  updatedAt: daysBefore(now, 2),
  updatedBy,
});

const toursOf = (rows: readonly ListingRow[], listings: readonly StaffListing[]) =>
  rows.flatMap((row) => {
    const listing = listings.find(({ id }) => id === sampleListingId(row.number));
    if (row.tourRooms === undefined || !listing) return [];
    const publishedAt = listing.publishedAt ?? listing.updatedAt;
    return [sampleTour(listing.code, listing.id, { rooms: row.tourRooms, publishedAt })];
  });

export type SampleOptions = {
  /** Real houses read from outside the repo on a team computer (`UPLINK_PRIVATE_SAMPLES`). */
  readonly privateHouses?: readonly PrivateSampleHouse[];
};

/**
 * Every piece of sample data, with dates counted back from `now`. Each call builds fresh objects,
 * so a caller may change them freely.
 */
export const createSamples = (
  now: Date = SAMPLE_EPOCH,
  { privateHouses = [] }: SampleOptions = {},
): Samples => {
  const areas = sampleAreas();
  const team = sampleTeam(now);
  const [owner, ...rest] = team;
  if (!owner) throw new Error('The sample team has an owner.');
  const agentIds: [string, ...string[]] = [
    owner.id,
    ...rest.filter(({ role }) => role === 'agent').map(({ id }) => id),
  ];
  const byId = new Map(areas.map((area) => [area.id, area]));
  const centroid = (key: string) => byId.get(sampleAreaId(key))?.centroid ?? { lat: 0, lng: 0 };
  const settings = sampleSettings(now, owner.id);
  const rows = [...SLEMANI_LISTINGS, ...ERBIL_LISTINGS];
  const context = { now, usdToIqd: settings.usdToIqd, centroid, staffIds: agentIds };
  const listings = rows.map((row) => listingFromRow(row, context));
  const tours = toursOf(rows, listings);
  const extra = privateHouseRecords(privateHouses, { ...context, areas: byId });
  listings.push(...extra.map(({ listing }) => listing));
  if (new Set(listings.map(({ code }) => code)).size !== listings.length) {
    throw new Error('Two sample houses have the same code.');
  }
  tours.push(...extra.map(({ tour }) => tour));
  const leads = sampleLeads(listings, agentIds, now);
  return {
    areas,
    listings,
    tours,
    hotScores: new Map([
      ...rows.map((row): [string, number] => [sampleListingId(row.number), row.hotScore]),
      ...extra.map(({ listing, hotScore }): [string, number] => [listing.id, hotScore]),
    ]),
    homeSections: sampleHomeSections(daysBefore(now, 30)),
    team,
    leads,
    submissions: sampleSubmissions(agentIds, sampleListingId(10), now),
    activity: sampleActivity({ listings, leads, team: [owner, ...rest] }, settings),
    settings,
    appConfig: {
      contact: settings.contact,
      minSupportedVersion: settings.minSupportedVersion,
      exchangeRate: { usdToIqd: settings.usdToIqd, updatedAt: settings.usdToIqdUpdatedAt },
      cities: sampleCities(),
      featureFlags: settings.featureFlags,
    },
  };
};

/** The id the samples use for the settings record, as the activity log names it. */
export const SAMPLE_SETTINGS_ID = sampleId('settings');
export { createListingFactory } from './factory.ts';
