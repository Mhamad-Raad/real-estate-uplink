import { HTTPException } from 'hono/http-exception';
import { describe, expect, it } from 'vitest';
import { memoryLogger } from '../../../tests/support/logger.ts';
import { apiErrorSchema } from '@uplink/contracts';
import {
  DomainError,
  ForbiddenError,
  NotFoundError,
  RateLimitedError,
  ServerBusyError,
  VersionConflictError,
} from '../kernel/errors.ts';
import { handleError, handleNotFound } from './error-handler.ts';
import { requestContext } from './request-context.ts';
import { createRouter } from './router.ts';

class PriceInvalidError extends DomainError {
  readonly code = 'LISTING_PRICE_INVALID';
  readonly kind = 'invalid';
}

class DatabaseError extends Error {
  readonly severity = 'ERROR';
  readonly code = '23505';
  readonly detail = 'Key (phone)=(+9647501234567) already exists.';
}

const throwing = (error: unknown) => {
  const log = memoryLogger();
  const app = createRouter();
  app.use(requestContext({ logger: log.logger, proxyHops: 0, socketAddress: () => undefined }));
  app.onError(handleError);
  app.notFound(handleNotFound);
  app.get('/boom', () => {
    throw error;
  });
  return { request: () => app.request('/boom', { headers: { 'X-Request-Id': 'r-9' } }), log };
};

const bodyOf = async (res: Response) => apiErrorSchema.parse(await res.json()).error;

describe('handleError', () => {
  it.each([
    [new PriceInvalidError('Price through us is above the official price'), 422],
    [new ForbiddenError('listing.publish'), 403],
    [new NotFoundError('listing'), 404],
    [new VersionConflictError('listing'), 409],
  ])('maps %s to %i', async (error, status) => {
    const res = await throwing(error).request();
    expect(res.status).toBe(status);
    expect(await bodyOf(res)).toEqual({
      code: error.code,
      message: error.message,
      requestId: 'r-9',
      ...(error.details === undefined ? {} : { details: error.details }),
    });
  });

  it('logs a lasting state once, as a warning', async () => {
    class SetupMissingError extends DomainError {
      readonly code = 'INTERNAL';
      readonly kind = 'unavailable';
      override readonly logOnce = true;
    }
    const { request, log } = throwing(new SetupMissingError('Not set up'));
    expect((await request()).status).toBe(503);
    expect((await request()).status).toBe(503);
    const lines = log.lines.filter(({ message }) => message === 'Not set up');
    expect(lines.map(({ level }) => level)).toEqual(['warn']);
  });

  it('tells a rate-limited client when to come back', async () => {
    const res = await throwing(new RateLimitedError(42)).request();
    expect(res.status).toBe(429);
    expect(res.headers.get('Retry-After')).toBe('42');
  });

  it('tells a client to come back when the server is busy, and logs it as a warning', async () => {
    const busy = throwing(new ServerBusyError(5));
    const res = await busy.request();
    expect(res.status).toBe(503);
    expect(res.headers.get('Retry-After')).toBe('5');
    expect(apiErrorSchema.parse(await res.json()).error.code).toBe('SERVER_BUSY');
    const lines = busy.log.lines.filter(({ message }) => message === 'The server is busy');
    expect(lines.map(({ level }) => level)).toEqual(['warn']);
  });

  it('keeps the status of a framework refusal', async () => {
    const res = await throwing(new HTTPException(401, { message: 'No session' })).request();
    expect(res.status).toBe(401);
    expect(await bodyOf(res)).toMatchObject({ code: 'UNAUTHENTICATED', message: 'No session' });
  });

  it('hides unknown errors and logs them without the values sent', async () => {
    const { request, log } = throwing(new DatabaseError('duplicate key (+9647501234567)'));
    const res = await request();
    expect(res.status).toBe(500);
    expect(await bodyOf(res)).toEqual({
      code: 'INTERNAL',
      message: 'Something went wrong',
      requestId: 'r-9',
    });
    const failure = log.lines.find((line) => line.message === 'request failed');
    expect(failure?.fields).toMatchObject({
      requestId: 'r-9',
      error: { type: 'Error', code: '23505' },
    });
    expect(JSON.stringify(log.lines)).not.toContain('+964');
  });

  it('wraps a thrown non-error value as an internal error', async () => {
    const res = await throwing('just a string').request();
    expect(res.status).toBe(500);
    expect((await bodyOf(res)).code).toBe('INTERNAL');
  });
});
