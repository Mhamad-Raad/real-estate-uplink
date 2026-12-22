import { z } from 'zod';

/** Apps translate errors by code; the message is English, for logs. */
export const apiErrorCodeSchema = z.enum([
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VERSION_CONFLICT',
  'RATE_LIMITED',
  'LISTING_PRICE_INVALID',
  'LISTING_STATUS_INVALID',
  'UPDATE_REQUIRED',
  'NETWORK',
  'INTERNAL',
]);

/** The one error format of the API: `{ error: { code, message, details, requestId } }`. */
export const apiErrorSchema = z.strictObject({
  error: z.strictObject({
    code: apiErrorCodeSchema,
    message: z.string().max(500),
    details: z.record(z.string(), z.json()).optional(),
    requestId: z.string().max(64),
  }),
});

export type ApiErrorCode = z.infer<typeof apiErrorCodeSchema>;
export type ApiError = z.infer<typeof apiErrorSchema>;
