import type { StaffRole } from '@uplink/contracts';
import { SAMPLE_EPOCH, sampleListingId } from '@uplink/contracts/samples';
import { FIXTURE_XML } from '@uplink/pano2vr/testing';
import { createHttpApi } from '../src/http/index.ts';
import type { UplinkApi } from '../src/index.ts';
import { createSampleApi, createSampleStaffAuth, type SampleApi } from '../src/sample/index.ts';
import { describeStaffToursContract, type ToursApi } from '../src/testing/index.ts';
import { sampleStorage } from './support/sample-media-routes.ts';
import { sampleServer } from './support/sample-server.ts';

const now = () => SAMPLE_EPOCH;

type Apis = {
  readonly staff: ToursApi;
  readonly public: Pick<UplinkApi['public'], 'getTour'>;
};

const worldOf = (reach: (api: SampleApi) => Apis) => () => {
  const api = createSampleApi({ now });
  const as = (role: StaffRole) => reach(api.actingAs(role)).staff;
  return Promise.resolve({
    owner: as('owner'),
    agent: as('agent'),
    viewer: as('viewer'),
    customer: reach(api).public,
    // Published, and one of the samples without a tour.
    house: () => api.staff.getListing(sampleListingId(3)),
    folder: FIXTURE_XML,
    otherFolder: FIXTURE_XML.replace('start="node2"', 'start="node5"'),
    pack: () => Promise.resolve(new Blob(['a room pack'])),
    // The sample worker is done after the import was looked at twice.
    settle: () => Promise.resolve(),
  });
};

describeStaffToursContract(
  'sample',
  worldOf((api) => api),
);

describeStaffToursContract(
  'http on a stand-in API',
  worldOf((sample) => {
    const api = { ...sample, auth: createSampleStaffAuth({ now }) };
    return createHttpApi({
      baseUrl: 'https://api.test',
      fetch: sampleServer(api),
      storageFetch: sampleStorage(api.staff),
    });
  }),
);
