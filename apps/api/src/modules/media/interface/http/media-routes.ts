import { createRoute, z } from '@hono/zod-openapi';
import {
  documentLinkSchema,
  idSchema,
  mediaActionRequestSchema,
  mediaUploadLinksSchema,
  mediaUploadSchema,
  photoOrderSchema,
  reorderListingPhotosRequestSchema,
  staffMediaSchema,
  startAgreementUploadRequestSchema,
  startMediaUploadRequestSchema,
} from '@uplink/contracts';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../../../../shared/http/app-env.ts';
import type { MediaUrl } from '../../../../shared/http/media-url.ts';
import {
  createRouter,
  errorContent,
  jsonBody,
  jsonContent,
} from '../../../../shared/http/router.ts';
import { staffContextOf } from '../../../../shared/http/staff-auth.ts';
import type { MediaUseCases } from '../../application/media-use-cases.ts';
import {
  presentDocumentLink,
  presentMediaUpload,
  presentPhotoOrder,
  presentStaffMedia,
  presentUploadLinks,
} from './media-presenters.ts';

const tags = ['media'];
const idParams = z.object({ id: idSchema });
const FAILURES = {
  400: errorContent('The request does not match its schema'),
  401: errorContent('Not signed in'),
  403: errorContent('Not allowed'),
  404: errorContent('No such house or file'),
  422: errorContent('A media rule was broken'),
  429: errorContent('Too many requests'),
};

const list = createRoute({
  method: 'get',
  path: '/v1/staff/listings/{id}/media',
  tags,
  summary: 'Every file of a house, in any status',
  request: { params: idParams },
  responses: { 200: jsonContent(z.array(staffMediaSchema), 'The files'), ...FAILURES },
});

const startUpload = createRoute({
  method: 'post',
  path: '/v1/staff/listings/{id}/media/uploads',
  tags,
  summary: 'Start sending a photo or a 360° room',
  request: { params: idParams, body: jsonBody(startMediaUploadRequestSchema) },
  responses: { 201: jsonContent(mediaUploadSchema, 'Where to send each part'), ...FAILURES },
});

const startAgreementUpload = createRoute({
  method: 'post',
  path: '/v1/staff/listings/{id}/agreement/uploads',
  tags,
  summary: "Start sending the owner's signed agreement, kept private",
  request: { params: idParams, body: jsonBody(startAgreementUploadRequestSchema) },
  responses: { 201: jsonContent(mediaUploadSchema, 'Where to send each part'), ...FAILURES },
});

const reorder = createRoute({
  method: 'put',
  path: '/v1/staff/listings/{id}/media/order',
  tags,
  summary: 'Put the ready photos in a new order; the first is the cover',
  request: { params: idParams, body: jsonBody(reorderListingPhotosRequestSchema) },
  responses: {
    200: jsonContent(photoOrderSchema, 'The photos in their order'),
    ...FAILURES,
    409: errorContent('Changed by someone else'),
  },
});

const renewLinks = createRoute({
  method: 'post',
  path: '/v1/staff/media/{id}/links',
  tags,
  summary: 'New links for the parts of an upload not sent yet',
  request: { params: idParams, body: jsonBody(mediaActionRequestSchema) },
  responses: {
    200: jsonContent(mediaUploadLinksSchema, 'Where to send each missing part'),
    ...FAILURES,
  },
});

const complete = createRoute({
  method: 'post',
  path: '/v1/staff/media/{id}/complete',
  tags,
  summary: 'Finish sending a file; the worker processes it next',
  request: { params: idParams, body: jsonBody(mediaActionRequestSchema) },
  responses: {
    200: jsonContent(staffMediaSchema, 'The file'),
    ...FAILURES,
    409: errorContent('Changed by someone else'),
  },
});

const retry = createRoute({
  method: 'post',
  path: '/v1/staff/media/{id}/retry',
  tags,
  summary: 'Process a failed file again',
  request: { params: idParams, body: jsonBody(mediaActionRequestSchema) },
  responses: {
    200: jsonContent(staffMediaSchema, 'The file'),
    ...FAILURES,
    409: errorContent('Changed by someone else'),
  },
});

const remove = createRoute({
  method: 'delete',
  path: '/v1/staff/media/{id}',
  tags,
  summary: 'Remove a file',
  request: { params: idParams },
  responses: { 204: { description: 'Removed' }, ...FAILURES },
});

const openDocument = createRoute({
  method: 'get',
  path: '/v1/staff/media/{id}/document',
  tags,
  summary: 'A five-minute download link to a private document',
  request: { params: idParams },
  responses: { 200: jsonContent(documentLinkSchema, 'The link'), ...FAILURES },
});

const WRITES = [startUpload, startAgreementUpload, reorder, renewLinks, complete, retry, remove];

/** The files of one house: list, start sending, put in order. */
const houseRoutes = (useCases: MediaUseCases, mediaUrl: MediaUrl) =>
  createRouter()
    .openapi(list, async (c) => {
      const files = await useCases.listMedia(staffContextOf(c), c.req.valid('param').id);
      return c.json(files.map(presentStaffMedia(mediaUrl)), 200);
    })
    .openapi(startUpload, async (c) => {
      const input = { listingId: c.req.valid('param').id, ...c.req.valid('json') };
      const started = await useCases.startUpload(staffContextOf(c), input);
      return c.json(presentMediaUpload(mediaUrl, started), 201);
    })
    .openapi(startAgreementUpload, async (c) => {
      const input = { listingId: c.req.valid('param').id, kind: 'document' as const };
      const started = await useCases.startUpload(staffContextOf(c), {
        ...input,
        ...c.req.valid('json'),
      });
      return c.json(presentMediaUpload(mediaUrl, started), 201);
    })
    .openapi(reorder, async (c) => {
      const input = { listingId: c.req.valid('param').id, ...c.req.valid('json') };
      const order = await useCases.reorderPhotos(staffContextOf(c), input);
      return c.json(presentPhotoOrder(mediaUrl, order), 200);
    });

/** One file: finish or renew its upload, retry, remove, open. */
const fileRoutes = (useCases: MediaUseCases, mediaUrl: MediaUrl) =>
  createRouter()
    .openapi(renewLinks, async (c) => {
      const renewed = await useCases.renewUpload(staffContextOf(c), c.req.valid('param').id);
      return c.json(presentUploadLinks(renewed), 200);
    })
    .openapi(complete, async (c) => {
      const done = await useCases.completeUpload(staffContextOf(c), c.req.valid('param').id);
      return c.json(presentStaffMedia(mediaUrl)(done), 200);
    })
    .openapi(retry, async (c) => {
      const retried = await useCases.retryMedia(staffContextOf(c), c.req.valid('param').id);
      return c.json(presentStaffMedia(mediaUrl)(retried), 200);
    })
    .openapi(remove, async (c) => {
      await useCases.removeMedia(staffContextOf(c), c.req.valid('param').id);
      return c.body(null, 204);
    })
    .openapi(openDocument, async (c) => {
      const link = await useCases.openDocument(staffContextOf(c), c.req.valid('param').id);
      return c.json(presentDocumentLink(link), 200);
    });

/** `limitWrites` runs before every write: the per-member rate limit. */
export const createStaffMediaRoutes = (
  useCases: MediaUseCases,
  mediaUrl: MediaUrl,
  limitWrites: MiddlewareHandler<AppEnv>,
) => {
  const router = createRouter();
  for (const route of WRITES) router.on(route.method, route.getRoutingPath(), limitWrites);
  return router
    .route('/', houseRoutes(useCases, mediaUrl))
    .route('/', fileRoutes(useCases, mediaUrl));
};
