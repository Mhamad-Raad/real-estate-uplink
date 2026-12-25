import type { ApiError, ApiErrorCode } from '@uplink/contracts';
import type { ErrorDetails } from '../kernel/errors.ts';

export const errorBody = (
  code: ApiErrorCode,
  message: string,
  requestId: string,
  details?: ErrorDetails,
): ApiError => ({
  error: {
    code,
    message,
    requestId,
    ...(details === undefined ? {} : { details: { ...details } }),
  },
});
