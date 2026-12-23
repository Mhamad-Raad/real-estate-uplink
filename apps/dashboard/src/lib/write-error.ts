import { isUplinkApiError } from '@uplink/api-client';

/**
 * How a failed staff write is explained: someone else saved first (reload and try again), the
 * input was refused, or anything else (try again).
 */
export type WriteError = 'conflict' | 'invalid' | 'failed';

export const writeErrorOf = (error: unknown): WriteError => {
  if (!isUplinkApiError(error)) return 'failed';
  switch (error.code) {
    case 'VERSION_CONFLICT':
      return 'conflict';
    case 'VALIDATION_FAILED':
      return 'invalid';
    case 'UNAUTHENTICATED':
    case 'FORBIDDEN':
    case 'NOT_FOUND':
    case 'RATE_LIMITED':
    case 'LISTING_PRICE_INVALID':
    case 'LISTING_STATUS_INVALID':
    case 'UPDATE_REQUIRED':
    case 'NETWORK':
    case 'INTERNAL':
      return 'failed';
  }
};
