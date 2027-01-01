import { createRoute, z } from '@hono/zod-openapi';
import { listingCodeSchema, publicTourQuerySchema, tourSchema } from '@uplink/contracts';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import { createRouter, errorContent, jsonContent } from '../../../../shared/http/router.ts';
import type { createGetPublicTour } from '../../application/public-tour.ts';
import { presentPublicTour } from './tour-presenters.ts';

export type GetPublicTour = ReturnType<typeof createGetPublicTour>;

const spec = (guard: readonly MiddlewareHandler<AppEnv>[]) =>
  createRoute({
    method: 'get',
    path: '/v1/public/listings/{code}/tour',
    tags: ['tours'],
    summary: 'The published walk-through of a house, in one language',
    middleware: [...guard],
    request: { params: z.object({ code: listingCodeSchema }), query: publicTourQuerySchema },
    responses: {
      200: jsonContent(tourSchema, 'The tour'),
      400: errorContent('The request does not match its schema'),
      404: errorContent('No such house, or no tour customers can see'),
      429: errorContent('Too many requests'),
    },
  });

/**
 * The tour customers walk through. It is a copy that changes only when staff publish, so the tag
 * of its body, which caches ask again with, changes only then too.
 */
export const createPublicTourRoutes = (
  getTour: GetPublicTour,
  guard: readonly MiddlewareHandler<AppEnv>[],
  mediaUrl: MediaUrl,
) =>
  createRouter().openapi(spec(guard), async (c) => {
    const tour = await getTour(c.req.valid('param').code);
    return c.json(presentPublicTour(tour, c.req.valid('query').locale, mediaUrl), 200);
  });
