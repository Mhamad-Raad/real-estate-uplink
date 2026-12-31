import type { UplinkApi } from '@uplink/api-client';
import { createHttpClient, httpPublicApi } from '@uplink/api-client/http';
import { configuredApiUrl } from '@/lib/configured-api';
import { withRealPublic } from './real-public';
import { sampleApi } from './sample-api';

/** The API at `EXPO_PUBLIC_API_URL` for what it serves so far; the samples alone without one. */
export const appApi: UplinkApi =
  configuredApiUrl === undefined
    ? sampleApi
    : withRealPublic(sampleApi, httpPublicApi(createHttpClient({ baseUrl: configuredApiUrl })));
