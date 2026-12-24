import 'server-only';
import type { PrivateSampleHouse } from '@uplink/contracts/samples';
import { loadPrivateHouses } from '@uplink/contracts/samples/private-files';
import { cache } from 'react';
import { privateSamplesOrigin } from './private-samples-origin';

/**
 * The private sample houses on this computer, read once per request on the server. Empty unless
 * `next dev` runs with `UPLINK_PRIVATE_SAMPLES` set (see `private-samples-origin.ts`).
 */
export const privateSampleHouses = cache((): readonly PrivateSampleHouse[] => {
  const origin = privateSamplesOrigin(process.env);
  const folder = process.env.UPLINK_PRIVATE_SAMPLES;
  if (origin === '' || folder === undefined) return [];
  return loadPrivateHouses(folder, { tourMediaUrl: `${origin}/private` });
});
