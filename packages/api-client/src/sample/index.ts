import type { ApiErrorCode, StaffRole } from '@uplink/contracts';
import { type PrivateSampleHouse, createSamples } from '@uplink/contracts/samples';
import type { UplinkApi } from '../port.ts';
import { samplePublicApi } from './public-api.ts';
import { sampleAdminApi } from './staff-admin.ts';
import { sampleInboxApi } from './staff-inbox.ts';
import { sampleListingsApi } from './staff-listings.ts';
import { sampleMediaApi } from './staff-media.ts';
import { sampleTourImportsApi } from './staff-tour-imports.ts';
import { sampleToursApi } from './staff-tours.ts';
import { actingAs, createStore, type SampleStore } from './store.ts';

export type SampleApiOptions = {
  /** How long every answer takes, to see loading states. */
  readonly latencyMs?: number;
  /** Every call fails with this code, to see error states. */
  readonly failure?: ApiErrorCode | null;
  /** The clock; sample dates are counted back from it. */
  readonly now?: () => Date;
  /** Real houses from outside the repo, on a team computer in development only. */
  readonly privateHouses?: readonly PrivateSampleHouse[];
  /**
   * The role the caller acts as (the first sample member in it). Owner by default. House answers
   * leave out the owner and notes, and house writes are refused, as in the API. The finer checks
   * (who may publish or feature) are the API's only. A photographer sees only the houses assigned
   * to them; the samples start with none assigned.
   */
  readonly actAs?: StaffRole;
};

export type SampleApiControls = {
  setLatency: (ms: number) => void;
  setFailure: (code: ApiErrorCode | null) => void;
};

export type SampleApi = UplinkApi & {
  readonly controls: SampleApiControls;
  /** The same data as another role sees it, for tests with two people at once. */
  readonly actingAs: (role: StaffRole) => SampleApi;
};

const apiOn = (store: SampleStore): SampleApi => ({
  public: samplePublicApi(store),
  staff: {
    ...sampleListingsApi(store),
    ...sampleMediaApi(store),
    ...sampleToursApi(store),
    ...sampleTourImportsApi(store),
    ...sampleInboxApi(store),
    ...sampleAdminApi(store),
  },
  controls: {
    setLatency: (ms) => {
      store.runtime.latencyMs = Math.max(0, ms);
    },
    setFailure: (code) => {
      store.runtime.failure = code;
    },
  },
  actingAs: (role) => apiOn(actingAs(store, role)),
});

/**
 * An in-memory API built from the samples, for Iteration 1 screens and for tests. Writes change
 * only this copy and are lost on reload. Never ship it: the store build uses the HTTP adapter.
 */
export const createSampleApi = ({
  latencyMs = 0,
  failure = null,
  now = () => new Date(),
  privateHouses = [],
  actAs = 'owner',
}: SampleApiOptions = {}): SampleApi => {
  const runtime = { latencyMs, failure };
  return apiOn(createStore(createSamples(now(), { privateHouses }), runtime, now, actAs));
};

export type { PrivateSampleHouse } from '@uplink/contracts/samples';
export {
  createSampleStaffAuth,
  SAMPLE_STAFF_AUTH,
  SAMPLE_STAFF_AUTH_RULES,
  type SampleStaffAuthOptions,
} from './staff-auth.ts';
