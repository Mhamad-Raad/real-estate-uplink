import { SAMPLE_MEDIA_ORIGIN } from '@uplink/contracts/samples';

/** The public URL of a stored file, from its storage key. */
export type MediaUrl = (key: string) => string;

const SAMPLE_PREFIX = 'samples/';

/**
 * Sample files (keys under `samples/`, from the seed) come from the sample media host, never from
 * our storage. Every other key needs the public media origin, which the media task sets up; until
 * then such a key is a mistake, and saying so beats sending a broken link.
 */
export const createMediaUrl =
  (publicOrigin: string | null): MediaUrl =>
  (key) => {
    if (key.startsWith(SAMPLE_PREFIX)) {
      return `${SAMPLE_MEDIA_ORIGIN}/${key.slice(SAMPLE_PREFIX.length)}`;
    }
    if (publicOrigin === null) throw new Error('No public media origin is set up yet');
    return `${publicOrigin}/${key}`;
  };
