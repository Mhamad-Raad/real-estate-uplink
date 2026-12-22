import type { ApiError } from '../kernel/api-error.ts';
import type { ErrorDetails } from '../kernel/errors.ts';

export const errorBody = (
  code: string,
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
