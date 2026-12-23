import { createRoute, z } from '@hono/zod-openapi';
import {
  archiveAreaRequestSchema,
  areaSchema,
  createAreaRequestSchema,
  idSchema,
  publicAreaQuerySchema,
  staffAreaQuerySchema,
  staffAreaSchema,
  updateAreaRequestSchema,
} from '@uplink/contracts';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import {
  createRouter,
  errorContent,
  jsonBody,
  jsonContent,
} from '../../../../shared/http/router.ts';
import { staffContextOf } from '../../../../shared/http/staff-auth.ts';
import type { createSetAreaArchived } from '../../application/archive-area.ts';
import type { createListPublicAreas, createListStaffAreas } from '../../application/list-areas.ts';
import type { createCreateArea, createUpdateArea } from '../../application/save-area.ts';
import { presentPublicArea, presentStaffArea } from './area-presenters.ts';

export type AreaUseCases = {
  readonly listStaffAreas: ReturnType<typeof createListStaffAreas>;
  readonly listPublicAreas: ReturnType<typeof createListPublicAreas>;
  readonly createArea: ReturnType<typeof createCreateArea>;
  readonly updateArea: ReturnType<typeof createUpdateArea>;
  readonly setAreaArchived: ReturnType<typeof createSetAreaArchived>;
};

const INVALID = { 400: errorContent('The request does not match its schema') };
const STAFF_FAILURES = {
  ...INVALID,
  401: errorContent('Not signed in'),
  403: errorContent('Not allowed'),
  422: errorContent('An area rule was broken'),
};
const idParams = z.object({ id: idSchema });

const listStaff = createRoute({
  method: 'get',
  path: '/v1/staff/areas',
  tags: ['areas'],
  summary: 'Every area, or one city and its neighbourhoods',
  request: { query: staffAreaQuerySchema },
  responses: {
    200: jsonContent(z.array(staffAreaSchema), 'The areas'),
    ...STAFF_FAILURES,
    404: errorContent('No such city'),
  },
});

const create = createRoute({
  method: 'post',
  path: '/v1/staff/areas',
  tags: ['areas'],
  summary: 'Add an area',
  request: { body: jsonBody(createAreaRequestSchema) },
  responses: { 201: jsonContent(staffAreaSchema, 'The new area'), ...STAFF_FAILURES },
});

const update = createRoute({
  method: 'put',
  path: '/v1/staff/areas/{id}',
  tags: ['areas'],
  summary: 'Change an area',
  request: { params: idParams, body: jsonBody(updateAreaRequestSchema) },
  responses: {
    200: jsonContent(staffAreaSchema, 'The area as saved'),
    ...STAFF_FAILURES,
    404: errorContent('No such area'),
    409: errorContent('Changed by someone else'),
  },
});

const archive = createRoute({
  method: 'post',
  path: '/v1/staff/areas/{id}/archive',
  tags: ['areas'],
  summary: 'Archive an area, or bring it back',
  request: { params: idParams, body: jsonBody(archiveAreaRequestSchema) },
  responses: {
    200: jsonContent(staffAreaSchema, 'The area as saved'),
    ...STAFF_FAILURES,
    404: errorContent('No such area'),
    409: errorContent('Changed by someone else'),
  },
});

const listPublic = createRoute({
  method: 'get',
  path: '/v1/public/areas',
  tags: ['areas'],
  summary: 'An active city and its active neighbourhoods',
  request: { query: publicAreaQuerySchema },
  responses: {
    200: jsonContent(z.array(areaSchema), 'The areas'),
    ...INVALID,
    404: errorContent('No such city'),
    429: errorContent('Too many requests'),
  },
});

export const createStaffAreaRoutes = (useCases: AreaUseCases) =>
  createRouter()
    .openapi(listStaff, async (c) => {
      const areas = await useCases.listStaffAreas(staffContextOf(c), c.req.valid('query'));
      return c.json(areas.map(presentStaffArea), 200);
    })
    .openapi(create, async (c) => {
      const { area } = c.req.valid('json');
      const created = await useCases.createArea(staffContextOf(c), area);
      return c.json(presentStaffArea(created), 201);
    })
    .openapi(update, async (c) => {
      const { version, area } = c.req.valid('json');
      const input = { id: c.req.valid('param').id, version, fields: area };
      return c.json(presentStaffArea(await useCases.updateArea(staffContextOf(c), input)), 200);
    })
    .openapi(archive, async (c) => {
      const input = { id: c.req.valid('param').id, ...c.req.valid('json') };
      const saved = await useCases.setAreaArchived(staffContextOf(c), input);
      return c.json(presentStaffArea(saved), 200);
    });

/** `guard` runs first: the rate limit and the cache headers. */
export const createPublicAreaRoutes = (
  useCases: AreaUseCases,
  guard: readonly MiddlewareHandler<AppEnv>[],
) => {
  const router = createRouter();
  router.use(listPublic.path, ...guard);
  return router.openapi(listPublic, async (c) => {
    const areas = await useCases.listPublicAreas(c.req.valid('query').cityId);
    return c.json(areas.map(presentPublicArea), 200);
  });
};
