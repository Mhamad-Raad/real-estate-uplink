import type { ListingWrite } from '@uplink/contracts';
import { sampleAreaId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { createHttpApi } from '../src/http/index.ts';
import { createIdempotencyKey } from '../src/index.ts';
import { createSampleApi, createSampleStaffAuth, SAMPLE_STAFF_AUTH } from '../src/sample/index.ts';
import {
  describeStaffAreasContract,
  describeStaffAuthContract,
  describeStaffListingsContract,
  describeStaffSettingsContract,
} from '../src/testing/index.ts';
import { sampleServer } from './support/sample-server.ts';

const now = () => SAMPLE_EPOCH;
const member = { ...SAMPLE_STAFF_AUTH, nextCode: () => SAMPLE_STAFF_AUTH.code };

const sample = () => ({
  staff: createSampleApi({ now }).staff,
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
const overHttp = () =>
  createHttpApi({ baseUrl: 'https://api.test', fetch: sampleServer(sample()) });

describeStaffAreasContract('sample', () => Promise.resolve(sample().staff));
describeStaffSettingsContract('sample', () => Promise.resolve(sample().staff));
describeStaffAuthContract('sample', () => Promise.resolve({ auth: sample().auth, member }));
// Only the sample adapter has the house calls so far; the HTTP adapter runs this once it has them.
describeStaffListingsContract('sample', () =>
  Promise.resolve({ staff: sample().staff, write: newHouse, newKey: createIdempotencyKey }),
);

describeStaffAreasContract('http on a stand-in API', () => Promise.resolve(overHttp().staff));
describeStaffSettingsContract('http on a stand-in API', () => Promise.resolve(overHttp().staff));
describeStaffAuthContract('http on a stand-in API', () =>
  Promise.resolve({ auth: overHttp().auth, member }),
);
