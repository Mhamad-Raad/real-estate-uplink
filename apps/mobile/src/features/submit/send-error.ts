import { isUplinkApiError } from '@uplink/api-client';
import type { ApiErrorCode } from '@uplink/contracts';

export type SendError = 'network' | 'rateLimited' | 'invalid' | 'generic';

const byCode = (code: ApiErrorCode): SendError => {
  switch (code) {
    case 'NETWORK':
      return 'network';
    case 'RATE_LIMITED':
      return 'rateLimited';
    case 'VALIDATION_FAILED':
    case 'NOT_FOUND':
      return 'invalid';
    case 'UNAUTHENTICATED':
    case 'FORBIDDEN':
    case 'VERSION_CONFLICT':
    case 'LISTING_PRICE_INVALID':
    case 'LISTING_STATUS_INVALID':
    case 'UPDATE_REQUIRED':
    case 'INTERNAL':
      return 'generic';
  }
};

/** Which words explain a failed send. Anything that is not an API error is a network problem. */
export const sendErrorOf = (error: unknown): SendError =>
  isUplinkApiError(error) ? byCode(error.code) : 'network';
