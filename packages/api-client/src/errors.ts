import type { ApiError, ApiErrorCode } from '@uplink/contracts';

type Details = NonNullable<ApiError['error']['details']>;

/** Every failed call rejects with this, so screens can show the right words for the code. */
export class UplinkApiError extends Error {
  override readonly name = 'UplinkApiError';
  readonly code: ApiErrorCode;
  readonly requestId: string | undefined;
  readonly details: Details | undefined;

  constructor(
    code: ApiErrorCode,
    message: string,
    extra: { readonly requestId?: string; readonly details?: Details } = {},
  ) {
    super(message);
    this.code = code;
    this.requestId = extra.requestId;
    this.details = extra.details;
  }
}

export const isUplinkApiError = (error: unknown): error is UplinkApiError =>
  error instanceof UplinkApiError;

/** Errors that will not change by asking again. Network trouble and server errors are retried. */
const FINAL: ReadonlySet<ApiErrorCode> = new Set<ApiErrorCode>([
  'VALIDATION_FAILED',
  'UNAUTHENTICATED',
  'FORBIDDEN',
  'NOT_FOUND',
  'VERSION_CONFLICT',
  'LISTING_PRICE_INVALID',
  'LISTING_STATUS_INVALID',
  'UPDATE_REQUIRED',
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
  'ORIGIN_NOT_ALLOWED',
  'SIGN_IN_LOCKED',
  'CLIENT_ADDRESS_UNKNOWN',
  'BAD_REQUEST',
  'METHOD_NOT_ALLOWED',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'IDEMPOTENCY_KEY_REQUIRED',
  'IDEMPOTENCY_KEY_REUSED',
]);

export const isRetryable = (error: unknown) => !isUplinkApiError(error) || !FINAL.has(error.code);
