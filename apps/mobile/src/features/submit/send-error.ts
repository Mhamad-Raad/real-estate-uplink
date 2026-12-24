import { isUplinkApiError } from '@uplink/api-client';
import type { ApiErrorCode } from '@uplink/contracts';
import { assertNever } from '@/lib/assert-never';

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
    // Still running under the same key, so "try again" returns the first answer. The rest are faults
    // of the request itself, which the person cannot fix in the form.
    case 'IDEMPOTENCY_IN_PROGRESS':
    case 'BAD_REQUEST':
    case 'METHOD_NOT_ALLOWED':
    case 'PAYLOAD_TOO_LARGE':
    case 'UNSUPPORTED_MEDIA_TYPE':
    case 'IDEMPOTENCY_KEY_REQUIRED':
    case 'IDEMPOTENCY_KEY_REUSED':
    case 'UNAUTHENTICATED':
    case 'FORBIDDEN':
    case 'VERSION_CONFLICT':
    case 'LISTING_PRICE_INVALID':
    case 'LISTING_STATUS_INVALID':
    case 'UPDATE_REQUIRED':
    case 'INTERNAL':
      return 'generic';
    default:
      return assertNever(code);
  }
};

/** Which words explain a failed send. Anything that is not an API error is a network problem. */
export const sendErrorOf = (error: unknown): SendError =>
  isUplinkApiError(error) ? byCode(error.code) : 'network';
