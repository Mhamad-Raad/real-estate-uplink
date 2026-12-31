import type { ApiError, ApiErrorCode } from '@uplink/contracts';

type Details = NonNullable<ApiError['error']['details']>;

type Extra = {
  readonly requestId?: string;
  readonly details?: Details;
  /** From the Retry-After header, when the details do not say. */
  readonly retryAfterSeconds?: number;
};

const secondsIn = (details: Details | undefined) => {
  const value = details?.retryAfterSeconds;
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
};

/** Every failed call rejects with this, so screens can show the right words for the code. */
export class UplinkApiError extends Error {
  override readonly name = 'UplinkApiError';
  readonly code: ApiErrorCode;
  readonly requestId: string | undefined;
  readonly details: Details | undefined;
  /** How long to wait before asking again (`RATE_LIMITED`, `SERVER_BUSY`, a paused sign-in). */
  readonly retryAfterSeconds: number | undefined;

  constructor(code: ApiErrorCode, message: string, extra: Extra = {}) {
    super(message);
    this.code = code;
    this.requestId = extra.requestId;
    this.details = extra.details;
    this.retryAfterSeconds = secondsIn(extra.details) ?? extra.retryAfterSeconds;
  }
}

export const isUplinkApiError = (error: unknown): error is UplinkApiError =>
  error instanceof UplinkApiError;

/**
 * Whether the API itself said this is not allowed. A proxy's or a firewall's own 403 page has no
 * request id, and says nothing about what the person may see.
 */
export const isRefusedByApi = (error: unknown): boolean =>
  isUplinkApiError(error) && error.code === 'FORBIDDEN' && error.requestId !== undefined;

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
