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
  // Staff sign-in. A wrong email and a wrong password get the same code.
  'INVALID_CREDENTIALS',
  'STAFF_DISABLED',
  'TWO_FACTOR_INVALID',
  'TWO_FACTOR_SETUP_REQUIRED',
  'TWO_FACTOR_ALREADY_ENABLED',
  'TWO_FACTOR_NOT_ENABLED',
  'TWO_FACTOR_CHALLENGE_EXPIRED',
  'RESET_TOKEN_INVALID',
  'STAFF_EMAIL_TAKEN',
  'STAFF_CHANGE_NOT_ALLOWED',
  // A cookie-based write from a page that is not the dashboard.
  'ORIGIN_NOT_ALLOWED',
  // Sign-in paused too often in a day for this account: only a password reset opens it.
  'SIGN_IN_LOCKED',
  // A sign-in write whose client address the API cannot tell (a proxy set up wrong).
  'CLIENT_ADDRESS_UNKNOWN',
  // Too many password checks are waiting; ask again after Retry-After.
  'SERVER_BUSY',
  // Refusals of the request itself, before any rule runs.
  'BAD_REQUEST',
  'METHOD_NOT_ALLOWED',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'IDEMPOTENCY_KEY_REQUIRED',
  'IDEMPOTENCY_KEY_REUSED',
  // The first request with this key is still running: asking again a little later is right.
  'IDEMPOTENCY_IN_PROGRESS',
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
