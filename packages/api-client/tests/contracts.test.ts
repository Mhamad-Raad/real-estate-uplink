import type { ListingWrite } from '@uplink/contracts';
import {
  createSamples,
  sampleAreaId,
  sampleListingId,
  SAMPLE_EPOCH,
} from '@uplink/contracts/samples';
import { createHttpApi } from '../src/http/index.ts';
import { createIdempotencyKey } from '../src/index.ts';
import {
  createSampleApi,
  createSampleStaffAuth,
  SAMPLE_STAFF_AUTH,
  type SampleApi,
} from '../src/sample/index.ts';
import {
  describePublicListingsContract,
  describeStaffAreasContract,
  describeStaffAuthContract,
  describeStaffListingsContract,
  describeStaffSettingsContract,
  type ListingsApi,
  type PublicListingsApi,
} from '../src/testing/index.ts';
import { sampleServer } from './support/sample-server.ts';

const now = () => SAMPLE_EPOCH;
const member = { ...SAMPLE_STAFF_AUTH, nextCode: () => SAMPLE_STAFF_AUTH.code };

const sample = () => ({
  ...createSampleApi({ now }),
  auth: createSampleStaffAuth({ now }),
});

const newHouse = (): ListingWrite => ({
  propertyType: 'house',
  price: { currency: 'USD', official: 15_000_000, ours: 14_500_000, terms: { kind: 'cash' } },
  facts: { bedrooms: 4, bathrooms: 3, sizeM2: 250, landM2: 300, furnished: false },
  features: ['garden', 'parking'],
  areaId: sampleAreaId('sarchnar'),
  location: { lat: 35.5745, lng: 45.3905 },
  locationPrecision: 'exact',
  title: { ckb: 'خانووی تاقیکردنەوە', en: 'Contract house' },
  description: { ckb: 'خانوویەک بۆ تاقیکردنەوە.' },
  owner: { name: 'Sample Owner', phone: '+9647500000990' },
  featured: null,
});

/** The HTTP adapter against a stand-in API that answers from a fresh sample. */
const overHttpOf = (api: SampleApi) =>
  createHttpApi({
    baseUrl: 'https://api.test',
    fetch: sampleServer({ ...api, auth: createSampleStaffAuth({ now }) }),
  });
const overHttp = () => overHttpOf(createSampleApi({ now }));

/** The farm UPL-0005 hides its place; UPL-0010 is a draft. */
const hiddenHouse = () => {
  const farm = createSamples().listings.find(({ code }) => code === 'UPL-0005');
  if (farm === undefined) throw new Error('The samples have no UPL-0005');
  return { code: farm.code, exact: farm.location };
};
const publicWorld = (api: PublicListingsApi) => () =>
  Promise.resolve({
    api,
    cityId: sampleAreaId('slemani'),
    otherCityId: sampleAreaId('erbil'),
    shownCode: 'UPL-0001',
    hidden: hiddenHouse(),
    draftCode: 'UPL-0010',
  });
describePublicListingsContract('sample', publicWorld(sample().public));
describePublicListingsContract('http on a stand-in API', publicWorld(overHttp().public));

describeStaffAreasContract('sample', () => Promise.resolve(sample().staff));
describeStaffSettingsContract('sample', () => Promise.resolve(sample().staff));
describeStaffAuthContract('sample', () => Promise.resolve({ auth: sample().auth, member }));
const samplePhotographer = createSamples().team.find(({ role }) => role === 'photographer');
/** One copy of the samples, used by an owner, a viewer and a photographer at once. */
const listingsWorld = (over: (api: SampleApi) => { readonly staff: ListingsApi }) => {
  const api = createSampleApi({ now });
  return Promise.resolve({
    staff: over(api).staff,
    viewer: over(api.actingAs('viewer')).staff,
    photographer: over(api.actingAs('photographer')).staff,
    photographerId: samplePhotographer?.id ?? '',
    houseWithPhotos: () => Promise.resolve(sampleListingId(1)),
    write: newHouse,
    newKey: createIdempotencyKey,
  });
};
describeStaffListingsContract('sample', () => listingsWorld((api) => api));

describeStaffAreasContract('http on a stand-in API', () => Promise.resolve(overHttp().staff));
describeStaffListingsContract('http on a stand-in API', () => listingsWorld(overHttpOf));
describeStaffSettingsContract('http on a stand-in API', () => Promise.resolve(overHttp().staff));
describeStaffAuthContract('http on a stand-in API', () =>
  Promise.resolve({ auth: overHttp().auth, member }),
);
