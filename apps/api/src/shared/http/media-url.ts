import { SAMPLE_MEDIA_ORIGIN } from '@uplink/contracts/samples';

/** The public URL of a stored file, from its storage key. */
export type MediaUrl = (key: string) => string;

const SAMPLE_PREFIX = 'samples/';

/**
 * Sample files (keys under `samples/`, from the seed) come from the sample media host, never from
 * our storage; every other key from the public media address.
 */
export const createMediaUrl =
  (publicOrigin: string): MediaUrl =>
  (key) =>
    key.startsWith(SAMPLE_PREFIX)
      ? `${SAMPLE_MEDIA_ORIGIN}/${key.slice(SAMPLE_PREFIX.length)}`
      : `${publicOrigin}/${key}`;
