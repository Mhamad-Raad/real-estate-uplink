import { createRoute, z } from '@hono/zod-openapi';
import {
  changeTourStatusRequestSchema,
  idSchema,
  mediaUploadSchema,
  saveTourRequestSchema,
  staffTourSchema,
  startTourImportRequestSchema,
  startTourRoomUploadRequestSchema,
  TOUR_IMPORT_MAX_BODY_BYTES,
  TOUR_SAVE_MAX_BODY_BYTES,
  tourImportActionRequestSchema,
  tourImportPlanSchema,
  tourImportSchema,
} from '@uplink/contracts';
import type { MediaUpload } from '@uplink/contracts';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import type { LargeBody } from '../../../../shared/http/guards.ts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import {
  createRouter,
  errorContent,
  jsonBody,
  jsonContent,
} from '../../../../shared/http/router.ts';
import { staffContextOf } from '../../../../shared/http/staff-auth.ts';
import type { TourUseCases } from '../../application/tour-use-cases.ts';
import { presentStaffTour, presentTourImport, presentTourImportPlan } from './tour-presenters.ts';

const tags = ['tours'];
const idParams = z.object({ id: idSchema });
const FAILURES = {
  400: errorContent('The request does not match its schema'),
  401: errorContent('Not signed in'),
  403: errorContent('Not allowed'),
  404: errorContent('No such house, tour or import'),
  422: errorContent('A tour rule was broken'),
  429: errorContent('Too many requests'),
};
const CONFLICT = { 409: errorContent('Changed by someone else') };
const TOUR_PATH = '/v1/staff/listings/{id}/tour';
const IMPORT_PATH = '/v1/staff/tour-imports/{id}';

/** The two tour writes that carry a whole tour; every other body keeps the usual limit. */
export const TOUR_BODIES: readonly LargeBody[] = [
  {
    method: 'POST',
    path: /^\/v1\/staff\/listings\/[^/]+\/tour\/imports$/,
    maxBytes: TOUR_IMPORT_MAX_BODY_BYTES,
  },
  {
    method: 'PUT',
    path: /^\/v1\/staff\/listings\/[^/]+\/tour$/,
    maxBytes: TOUR_SAVE_MAX_BODY_BYTES,
  },
];

const getTour = createRoute({
  method: 'get',
  path: TOUR_PATH,
  tags,
  summary: "The draft of a house's tour; null when it has none",
  request: { params: idParams },
  responses: { 200: jsonContent(staffTourSchema.nullable(), 'The tour'), ...FAILURES },
});

const saveTour = createRoute({
  method: 'put',
  path: TOUR_PATH,
  tags,
  summary: 'Save the draft; customers keep what was published',
  request: { params: idParams, body: jsonBody(saveTourRequestSchema) },
  responses: { 200: jsonContent(staffTourSchema, 'The tour'), ...FAILURES, ...CONFLICT },
});

const changeStatus = createRoute({
  method: 'post',
  path: `${TOUR_PATH}/status`,
  tags,
  summary: 'Publish the draft as it is, or hide the tour from customers',
  request: { params: idParams, body: jsonBody(changeTourStatusRequestSchema) },
  responses: { 200: jsonContent(staffTourSchema, 'The tour'), ...FAILURES, ...CONFLICT },
});

const getImport = createRoute({
  method: 'get',
  path: `${TOUR_PATH}/import`,
  tags,
  summary: "The house's import under way, or how its last one ended",
  request: { params: idParams },
  responses: { 200: jsonContent(tourImportSchema.nullable(), 'The import'), ...FAILURES },
});

const startImport = createRoute({
  method: 'post',
  path: `${TOUR_PATH}/imports`,
  tags,
  summary: 'Start an import from a pano.xml, or go on with the running one of the same file',
  request: { params: idParams, body: jsonBody(startTourImportRequestSchema) },
  responses: { 200: jsonContent(tourImportPlanSchema, 'What to send'), ...FAILURES },
});

const cancelImport = createRoute({
  method: 'post',
  path: `${IMPORT_PATH}/cancel`,
  tags,
  summary: 'Stop an import and remove what it sent',
  request: { params: idParams, body: jsonBody(tourImportActionRequestSchema) },
  responses: { 200: jsonContent(tourImportSchema, 'The import'), ...FAILURES },
});

const sendRoom = createRoute({
  method: 'post',
  path: `${IMPORT_PATH}/rooms/{roomId}/upload`,
  tags,
  summary: 'Start sending a room as one room pack, also again',
  request: {
    params: z.object({ id: idSchema, roomId: idSchema }),
    body: jsonBody(startTourRoomUploadRequestSchema),
  },
  responses: { 201: jsonContent(mediaUploadSchema, 'Where to send each part'), ...FAILURES },
});

/** Runs before the route: the per-member limits. */
export type TourGuards = {
  /** Every write. */
  readonly writes: MiddlewareHandler<AppEnv>;
  /** Starting an import, which reads a large file. */
  readonly startImport: MiddlewareHandler<AppEnv>;
};

type Started = Awaited<ReturnType<TourUseCases['sendRoom']>>;
/** How the media module shows an upload; the composition root passes it. */
export type PresentUpload = (started: Started) => MediaUpload;

export const createStaffTourRoutes = (
  useCases: TourUseCases,
  guards: TourGuards,
  mediaUrl: MediaUrl,
  presentUpload: PresentUpload,
) => {
  const present = presentStaffTour(mediaUrl);
  const router = createRouter();
  for (const route of [saveTour, changeStatus, startImport, cancelImport, sendRoom]) {
    router.on(route.method, route.getRoutingPath(), guards.writes);
  }
  router.on(startImport.method, startImport.getRoutingPath(), guards.startImport);
  return router
    .openapi(getTour, async (c) => {
      const tour = await useCases.getTour(staffContextOf(c), c.req.valid('param').id);
      return c.json(tour === null ? null : present(tour), 200);
    })
    .openapi(saveTour, async (c) => {
      const input = { listingId: c.req.valid('param').id, ...c.req.valid('json') };
      return c.json(present(await useCases.saveTour(staffContextOf(c), input)), 200);
    })
    .openapi(changeStatus, async (c) => {
      const input = { listingId: c.req.valid('param').id, ...c.req.valid('json') };
      return c.json(present(await useCases.changeTourStatus(staffContextOf(c), input)), 200);
    })
    .openapi(getImport, async (c) => {
      const found = await useCases.getTourImport(staffContextOf(c), c.req.valid('param').id);
      return c.json(found === null ? null : presentTourImport(found), 200);
    })
    .openapi(startImport, async (c) => {
      const input = { listingId: c.req.valid('param').id, ...c.req.valid('json') };
      const plan = await useCases.startTourImport(staffContextOf(c), input);
      return c.json(presentTourImportPlan(plan), 200);
    })
    .openapi(cancelImport, async (c) => {
      const ended = await useCases.cancelTourImport(staffContextOf(c), c.req.valid('param').id);
      return c.json(presentTourImport(ended), 200);
    })
    .openapi(sendRoom, async (c) => {
      const { id: importId, roomId } = c.req.valid('param');
      const { bytes } = c.req.valid('json');
      const started = await useCases.sendRoom(staffContextOf(c), { importId, roomId, bytes });
      return c.json(presentUpload(started), 201);
    });
};
