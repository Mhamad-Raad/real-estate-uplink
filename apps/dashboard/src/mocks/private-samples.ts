import 'server-only';
import type { PrivateSampleHouse } from '@uplink/contracts/samples';
import { loadPrivateHouses } from '@uplink/contracts/samples/private-files';
import { cache } from 'react';

/**
 * The private sample houses on this computer, read once per request on the server. Empty unless
 * `next dev` runs with `UPLINK_PRIVATE_SAMPLES` set (see `private-samples-origin.ts`). The origin
 * is written into the code when it is compiled (next.config `env`), empty in every build, so a
 * build drops the call to the loader.
 */
export const privateSampleHouses = cache((): readonly PrivateSampleHouse[] => {
  const origin = process.env.UPLINK_PRIVATE_SAMPLES_ORIGIN ?? '';
  if (origin === '') return [];
  const folder = process.env.UPLINK_PRIVATE_SAMPLES;
  if (folder === undefined) return [];
  return loadPrivateHouses(folder, { tourMediaUrl: `${origin}/private` });
});
