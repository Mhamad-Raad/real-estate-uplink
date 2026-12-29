import { isUplinkApiError } from '@uplink/api-client';

export type ReadFailure = 'missing' | 'offline' | 'failed';

/** Why something could not be read: not there (or a code that cannot exist), no internet, or else. */
export const readFailure = (error: unknown): ReadFailure => {
  if (!isUplinkApiError(error)) return 'failed';
  if (error.code === 'NOT_FOUND' || error.code === 'VALIDATION_FAILED') return 'missing';
  return error.code === 'NETWORK' ? 'offline' : 'failed';
};
