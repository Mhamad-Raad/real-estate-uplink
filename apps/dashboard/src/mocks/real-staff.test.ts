import { createHttpApi } from '@uplink/api-client/http';
import { createSampleApi } from '@uplink/api-client/sample';
import { sampleListingId } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { withRealStaff } from './real-staff';

const HOUSE = sampleListingId(1);

describe('the dashboard on the real API', () => {
  it('sends every house call to the API, and never asks the samples for its tour', async () => {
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
      staff.changeListingStatus(HOUSE, { ...at, status: 'archived' }),
      staff.unfeatureListing(HOUSE, at),
      staff.listListingPrices(HOUSE, {}),
      staff.reorderListingPhotos(HOUSE, { ...at, photoIds: [] }),
    ]);
    const house = `/v1/staff/listings/${HOUSE}`;
    expect(asked).toEqual([
      'GET /v1/staff/listings',
      `GET ${house}`,
      `POST ${house}/status`,
      `POST ${house}/unfeature`,
      `GET ${house}/prices`,
      `PUT ${house}/media/order`,
    ]);
    expect(await staff.getTour(HOUSE)).toBeNull();
  });
});
