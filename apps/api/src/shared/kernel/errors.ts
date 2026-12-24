import type { ApiError, ApiErrorCode } from '@uplink/contracts';

/** What kind of failure an error is. The HTTP layer maps each kind to one status code. */
export type ErrorKind =
  | 'invalid'
  | 'unauthenticated'
  | 'forbidden'
  | 'not_found'
  | 'conflict'
  | 'rate_limited'
  | 'unavailable';

export type ErrorDetails = NonNullable<ApiError['error']['details']>;

/**
 * A rule of the business was broken. `code` is stable (apps translate by it), `message` is English
 * for logs, and `details` must never hold personal data.
 */
export abstract class DomainError extends Error {
  abstract readonly code: ApiErrorCode;
  abstract readonly kind: ErrorKind;
  readonly details: ErrorDetails | undefined;
  /**
   * A state that lasts, such as missing set-up: logged once per process as a warning, not on
   * every request.
   */
  readonly logOnce: boolean = false;

  constructor(message: string, details?: ErrorDetails) {
    super(message);
    this.name = new.target.name;
    this.details = details;
  }
}

export class UnauthenticatedError extends DomainError {
  readonly code = 'UNAUTHENTICATED';
  readonly kind = 'unauthenticated';

  constructor() {
    super('Sign in first');
  }
}

export class ForbiddenError extends DomainError {
  readonly code = 'FORBIDDEN';
  readonly kind = 'forbidden';

  constructor(action: string) {
    super(`Not allowed to ${action}`, { action });
  }
}

export class NotFoundError extends DomainError {
  readonly code = 'NOT_FOUND';
  readonly kind = 'not_found';

  constructor(entity: string) {
    super(`${entity} not found`, { entity });
  }
}

export class VersionConflictError extends DomainError {
  readonly code = 'VERSION_CONFLICT';
  readonly kind = 'conflict';

  constructor(entity: string) {
    super(`${entity} was changed by someone else`, { entity });
  }
}

/** Too much work is waiting already (password hashing); asking again shortly is right. */
export class ServerBusyError extends DomainError {
  readonly code = 'SERVER_BUSY';
  readonly kind = 'unavailable';
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super('The server is busy', { retryAfterSeconds });
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class RateLimitedError extends DomainError {
  readonly code = 'RATE_LIMITED';
  readonly kind = 'rate_limited';
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super('Too many requests', { retryAfterSeconds });
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
