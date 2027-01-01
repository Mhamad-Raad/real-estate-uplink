import type { ListingWrite, StaffRole } from '@uplink/contracts';
import { sampleAreaId, SAMPLE_EPOCH, sampleListingId } from '@uplink/contracts/samples';
import { createHttpApi } from '../src/http/index.ts';
import { createIdempotencyKey, type StaffApi, type StaffMediaApi } from '../src/index.ts';
import { createSampleApi, createSampleStaffAuth } from '../src/sample/index.ts';
import { describeStaffMediaContract } from '../src/testing/index.ts';
import { sampleStorage } from './support/sample-media-routes.ts';
import { sampleServer } from './support/sample-server.ts';

const now = () => SAMPLE_EPOCH;

const NEW_HOUSE: ListingWrite = {
  propertyType: 'house',
  price: { currency: 'USD', official: 15_000_000, ours: 14_500_000, terms: { kind: 'cash' } },
  facts: { bedrooms: 4, bathrooms: 3, sizeM2: 250, furnished: false },
  features: [],
  areaId: sampleAreaId('sarchnar'),
  location: { lat: 35.5745, lng: 45.3905 },
  locationPrecision: 'exact',
  title: { ckb: 'خانووی تاقیکردنەوە' },
  description: { ckb: 'خانوویەک بۆ تاقیکردنەوە.' },
  owner: { name: 'Sample Owner', phone: '+9647500000990' },
  featured: null,
};

type Staff = StaffMediaApi & Pick<StaffApi, 'getListing' | 'createListing'>;

const worldOf = (apiAs: (role: StaffRole) => Staff) => () => {
  const staff = apiAs('owner');
  return Promise.resolve({
    staff,
    viewer: apiAs('viewer'),
    house: () => staff.createListing(NEW_HOUSE, { idempotencyKey: createIdempotencyKey() }),
    // One of the samples, so it is in the viewer's own copy too.
    houseWithAgreement: () => staff.getListing(sampleListingId(1)),
    photo: () => Promise.resolve(new Blob(['a photo'], { type: 'image/jpeg' })),
    document: () => Promise.resolve(new Blob(['%PDF-1.4 a deed'], { type: 'application/pdf' })),
    // The sample worker is done after the files were looked at twice.
    settle: () => Promise.resolve(),
  });
};

describeStaffMediaContract(
  'sample',
  worldOf((actAs) => createSampleApi({ now, actAs }).staff),
);

describeStaffMediaContract(
  'http on a stand-in API',
  worldOf((actAs) => {
    const api = { ...createSampleApi({ now, actAs }), auth: createSampleStaffAuth({ now }) };
    const storageFetch = sampleStorage(api.staff);
    return createHttpApi({ baseUrl: 'https://api.test', fetch: sampleServer(api), storageFetch })
      .staff;
  }),
);
