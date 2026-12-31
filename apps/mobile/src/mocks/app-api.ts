import type { UplinkApi } from '@uplink/api-client';
import { createHttpClient, httpPublicApi } from '@uplink/api-client/http';
import { parseApiUrl } from '@/lib/api-url';
import { isKitEnabled } from '@/lib/kit-enabled';
import { withRealPublic } from './real-public';
import { sampleApi } from './sample-api';

const apiUrl = parseApiUrl(process.env.EXPO_PUBLIC_API_URL, { isTeamBuild: isKitEnabled });

/** The API at `EXPO_PUBLIC_API_URL` for what it serves so far; the samples alone without one. */
export const appApi: UplinkApi =
  apiUrl === undefined
    ? sampleApi
    : withRealPublic(sampleApi, httpPublicApi(createHttpClient({ baseUrl: apiUrl })));
