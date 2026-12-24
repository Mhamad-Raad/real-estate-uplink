import 'server-only';
import type { UplinkApi } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { cache } from 'react';
import { getServerHttpApi } from '@/lib/server-http';
import { withRealStaff } from './real-staff';
import { privateSampleHouses } from './private-samples';

/**
 * Server renders read through the same mix as the browser: the API for what it serves, called
 * with this request's staff cookies, and the samples (no delay, one copy per request) for the rest.
 */
export const getServerApi = cache(async (): Promise<UplinkApi> => {
  const sample = createSampleApi({ privateHouses: privateSampleHouses() });
  const http = await getServerHttpApi();
  return http === undefined ? sample : withRealStaff(sample, http);
});
