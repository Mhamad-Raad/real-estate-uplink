import { privatePhotoPath } from '@uplink/contracts/samples/photo-urls';

/**
 * The local address of a private sample photo, or undefined for any other photo. The origin is
 * set by `next.config.ts` and is empty in builds, so there it is always undefined.
 */
export const privatePhotoUrl = (url: string): string | undefined => {
  const origin = process.env.UPLINK_PRIVATE_SAMPLES_ORIGIN ?? '';
  const path = privatePhotoPath(url);
  return origin === '' || path === undefined ? undefined : `${origin}/private/${path}`;
};
