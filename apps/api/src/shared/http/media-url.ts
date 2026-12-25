import { SAMPLE_MEDIA_ORIGIN } from '@uplink/contracts/samples';
import type { Logger } from '../kernel/logger.ts';

/** The public URL of a stored file from its storage key, or null when it cannot be served. */
export type MediaUrl = (key: string) => string | null;

const SAMPLE_PREFIX = 'samples/';

/**
 * Sample files (keys under `samples/`, from the seed) come from the sample media host, never from
 * our storage; every other key from the public media origin. Production refuses to start without
 * that origin; elsewhere such files are left out, and the first one says so once in the log.
 */
export const createMediaUrl = (publicOrigin: string | undefined, logger: Logger): MediaUrl => {
  let warned = false;
  return (key) => {
    if (key.startsWith(SAMPLE_PREFIX)) {
      return `${SAMPLE_MEDIA_ORIGIN}/${key.slice(SAMPLE_PREFIX.length)}`;
    }
    if (publicOrigin !== undefined) return `${publicOrigin}/${key}`;
    if (!warned) {
      warned = true;
      logger.warn(
        { setting: 'MEDIA_PUBLIC_ORIGIN' },
        'No media origin: uploaded media is left out',
      );
    }
    return null;
  };
};
