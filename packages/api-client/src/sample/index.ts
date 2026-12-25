import type { ApiErrorCode } from '@uplink/contracts';
import { type PrivateSampleHouse, createSamples } from '@uplink/contracts/samples';
import type { UplinkApi } from '../port.ts';
import { samplePublicApi } from './public-api.ts';
import { sampleAdminApi } from './staff-admin.ts';
import { sampleInboxApi } from './staff-inbox.ts';
import { sampleListingsApi } from './staff-listings.ts';
import { sampleToursApi } from './staff-tours.ts';
import { createStore } from './store.ts';

export type SampleApiOptions = {
  /** How long every answer takes, to see loading states. */
  readonly latencyMs?: number;
  /** Every call fails with this code, to see error states. */
  readonly failure?: ApiErrorCode | null;
  /** The clock; sample dates are counted back from it. */
  readonly now?: () => Date;
  /** Real houses from outside the repo, on a team computer in development only. */
  readonly privateHouses?: readonly PrivateSampleHouse[];
};

export type SampleApiControls = {
  setLatency: (ms: number) => void;
  setFailure: (code: ApiErrorCode | null) => void;
};

export type SampleApi = UplinkApi & { readonly controls: SampleApiControls };

/**
 * An in-memory API built from the samples, for Iteration 1 screens and for tests. Writes change
 * only this copy and are lost on reload. Never ship it: the store build uses the HTTP adapter.
 */
export const createSampleApi = ({
  latencyMs = 0,
  failure = null,
  now = () => new Date(),
  privateHouses = [],
}: SampleApiOptions = {}): SampleApi => {
  const runtime = { latencyMs, failure };
  const store = createStore(createSamples(now(), { privateHouses }), runtime, now);
  return {
    public: samplePublicApi(store),
    staff: {
      ...sampleListingsApi(store),
      ...sampleToursApi(store),
      ...sampleInboxApi(store),
      ...sampleAdminApi(store),
    },
    controls: {
      setLatency: (ms) => {
        runtime.latencyMs = Math.max(0, ms);
      },
      setFailure: (code) => {
        runtime.failure = code;
      },
    },
  };
};

export {
  type PrivateSampleHouse,
  SAMPLE_MEDIA_ORIGIN,
  privatePhotoPath,
  samplePhotoFile,
} from '@uplink/contracts/samples';
export {
  createSampleStaffAuth,
  SAMPLE_STAFF_AUTH,
  SAMPLE_STAFF_AUTH_RULES,
  type SampleStaffAuthOptions,
} from './staff-auth.ts';
