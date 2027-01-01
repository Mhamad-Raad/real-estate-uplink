import { createHttpApi } from '@uplink/api-client/http';
import { createSampleApi } from '@uplink/api-client/sample';
import type { ListingWrite } from '@uplink/contracts';
import { sampleAreaId, sampleListingId } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { withRealStaff } from './real-staff';

const HOUSE = sampleListingId(1);
const NEW_HOUSE: ListingWrite = {
  propertyType: 'house',
  price: { currency: 'USD', official: 15_000_000, ours: 14_500_000, terms: { kind: 'cash' } },
  facts: { sizeM2: 250, furnished: false },
  features: [],
  areaId: sampleAreaId('sarchnar'),
  location: { lat: 35.5745, lng: 45.3905 },
  locationPrecision: 'approximate',
  title: { ckb: 'خانووی نوێ' },
  description: { ckb: 'خانوویەکی نوێ.' },
  owner: { name: 'Sample Owner', phone: '+9647500000990' },
  featured: null,
};

describe('the dashboard on the real API', () => {
  it('sends every house and tour call to the API', async () => {
    const asked: string[] = [];
    const http = createHttpApi({
      baseUrl: '',
      fetch: (input, { method }) => {
        asked.push(`${method ?? ''} ${input}`);
        return Promise.resolve(new Response(null, { status: 403 }));
      },
    });
    const { staff } = withRealStaff(createSampleApi(), http);
    const at = { version: 1 } as const;
    await Promise.allSettled([
      staff.listListings({}, {}),
      staff.getListing(HOUSE),
      staff.createListing(NEW_HOUSE, { idempotencyKey: 'a-key-of-the-form' }),
      staff.saveListing(HOUSE, { ...at, listing: NEW_HOUSE }),
      staff.setListingPrices(HOUSE, { ...at, price: NEW_HOUSE.price }),
      staff.featureListing(HOUSE, {
        ...at,
        featured: { until: '2027-01-01T00:00:00.000Z', rank: 1 },
      }),
      staff.changeListingStatus(HOUSE, { ...at, status: 'archived' }),
      staff.unfeatureListing(HOUSE, at),
      staff.listListingPrices(HOUSE, {}),
      staff.listListingHistory(HOUSE, {}),
      staff.assignPhotographer(HOUSE, { ...at, photographerId: null }),
      staff.listHousePhotographers(HOUSE),
      staff.reorderListingPhotos(HOUSE, { ...at, photoIds: [] }),
      staff.getTour(HOUSE),
      staff.saveTour(HOUSE, { ...at, tour: { startSceneId: 'hall', scenes: [] } }),
      staff.changeTourStatus(HOUSE, { ...at, status: 'published' }),
      staff.getTourImport(HOUSE),
      staff.startTourImport(HOUSE, { panoXml: '<tour/>' }),
      staff.cancelTourImport('an-import'),
      staff.startTourRoomUpload('an-import', 'a-room', { bytes: 1 }),
    ]);
    const house = `/v1/staff/listings/${HOUSE}`;
    expect(asked).toEqual([
      'GET /v1/staff/listings',
      `GET ${house}`,
      'POST /v1/staff/listings',
      `PUT ${house}`,
      `PUT ${house}/prices`,
      `POST ${house}/feature`,
      `POST ${house}/status`,
      `POST ${house}/unfeature`,
      `GET ${house}/prices`,
      `GET ${house}/history`,
      `PUT ${house}/photographer`,
      `GET ${house}/photographers`,
      `PUT ${house}/media/order`,
      `GET ${house}/tour`,
      `PUT ${house}/tour`,
      `POST ${house}/tour/status`,
      `GET ${house}/tour/import`,
      `POST ${house}/tour/imports`,
      'POST /v1/staff/tour-imports/an-import/cancel',
      'POST /v1/staff/tour-imports/an-import/rooms/a-room/upload',
    ]);
  });
});
