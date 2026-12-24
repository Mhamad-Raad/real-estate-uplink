import type { ApiErrorCode } from '@uplink/contracts';
import type { Context, ErrorHandler, NotFoundHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { assertNever } from '../kernel/assert-never.ts';
import { describeError } from '../kernel/describe-error.ts';
import {
  DomainError,
  RateLimitedError,
  ServerBusyError,
  type ErrorKind,
} from '../kernel/errors.ts';
import type { AppEnv } from './app-env.ts';
import { errorBody } from './error-body.ts';

const STATUS: Readonly<Record<ErrorKind, ContentfulStatusCode>> = {
  invalid: 422,
  unauthenticated: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
  unavailable: 503,
};

const httpCode = (status: number): ApiErrorCode => {
  switch (status) {
    case 400:
      return 'BAD_REQUEST';
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 405:
      return 'METHOD_NOT_ALLOWED';
    case 413:
      return 'PAYLOAD_TOO_LARGE';
    case 415:
      return 'UNSUPPORTED_MEDIA_TYPE';
    default:
      return status >= 500 ? 'INTERNAL' : 'BAD_REQUEST';
  }
};

const describeKind = (kind: ErrorKind) => {
  switch (kind) {
    case 'invalid':
    case 'unauthenticated':
    case 'forbidden':
    case 'not_found':
    case 'conflict':
    case 'rate_limited':
      return 'warn';
    case 'unavailable':
      return 'error';
    default:
      return assertNever(kind);
  }
};

const loggedOnce = new Set<string>();

const logDomainError = (c: Context<AppEnv>, error: DomainError) => {
  if (!error.logOnce) {
    // A busy server is load, not a fault: it pages no one.
    const level = error instanceof ServerBusyError ? 'warn' : describeKind(error.kind);
    c.var.logger[level]({ code: error.code }, error.message);
  } else if (!loggedOnce.has(error.name)) {
    loggedOnce.add(error.name);
    c.var.logger.warn({ code: error.code }, error.message);
  }
};

const fromDomainError = (c: Context<AppEnv>, error: DomainError) => {
  logDomainError(c, error);
  if (error instanceof RateLimitedError || error instanceof ServerBusyError) {
    c.header('Retry-After', String(error.retryAfterSeconds));
  }
  const body = errorBody(error.code, error.message, c.var.requestId, error.details);
  return c.json(body, STATUS[error.kind]);
};

/** Turns every thrown error into the one API error format. Unknown errors reveal nothing. */
export const handleError: ErrorHandler<AppEnv> = (error, c) => {
  if (error instanceof DomainError) return fromDomainError(c, error);
  if (error instanceof HTTPException && error.status < 500) {
    const code = httpCode(error.status);
    c.var.logger.warn({ code }, 'request refused');
    return c.json(errorBody(code, error.message || code, c.var.requestId), error.status);
  }
  c.var.logger.error({ error: describeError(error) }, 'request failed');
  return c.json(errorBody('INTERNAL', 'Something went wrong', c.var.requestId), 500);
};

export const handleNotFound: NotFoundHandler<AppEnv> = (c) =>
  c.json(errorBody('NOT_FOUND', 'No such route', c.var.requestId), 404);
