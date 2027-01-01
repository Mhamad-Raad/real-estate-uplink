import {
  mediaActionRequestSchema,
  startAgreementUploadRequestSchema,
  startMediaUploadRequestSchema,
} from '@uplink/contracts';
import type { FetchLike } from '../../src/http/index.ts';
import type { StaffApi } from '../../src/port.ts';
import { parsed, type Route } from './sample-server.ts';

export const MEDIA_ROUTE = /^\/v1\/staff\/media\/([^/]+)(\/[a-z]+)?$/;
const fileIn = (url: URL) => decodeURIComponent(MEDIA_ROUTE.exec(url.pathname)?.[1] ?? '');
const houseIn = (url: URL) => decodeURIComponent(url.pathname.split('/')[4] ?? '');
const HOUSE = '/v1/staff/listings/:id';
const FILE = '/v1/staff/media/:id';
const DOCUMENTS = 'https://storage.test/documents/';

/** A write on one file that needs only its id; its body must be empty. */
const action =
  (run: (id: string) => Promise<unknown>): Route =>
  (body, url) => {
    parsed(mediaActionRequestSchema, body);
    return run(fileIn(url));
  };

/** The media routes of the stand-in API. */
export const staffMediaRoutes = (staff: StaffApi): Record<string, Route> => ({
  [`GET ${HOUSE}/media`]: (_, url) => staff.listListingMedia(houseIn(url)),
  [`POST ${HOUSE}/media/uploads`]: (body, url) =>
    staff.startMediaUpload(houseIn(url), parsed(startMediaUploadRequestSchema, body)),
  [`POST ${HOUSE}/agreement/uploads`]: (body, url) =>
    staff.startAgreementUpload(houseIn(url), parsed(startAgreementUploadRequestSchema, body)),
  [`POST ${FILE}/links`]: action((id) => staff.renewUploadLinks(id)),
  [`POST ${FILE}/complete`]: action((id) => staff.completeUpload(id)),
  [`POST ${FILE}/retry`]: action((id) => staff.retryMedia(id)),
  [`DELETE ${FILE}`]: (_, url) => staff.removeMedia(fileIn(url)),
  [`GET ${FILE}/document`]: async (_, url) => {
    await staff.readDocument(fileIn(url));
    const expiresAt = new Date(Date.now() + 300_000).toISOString();
    return { url: `${DOCUMENTS}${fileIn(url)}`, expiresAt };
  },
});

/** The storage behind the stand-in API's links: takes parts and gives documents. */
export const sampleStorage =
  (staff: StaffApi): FetchLike =>
  async (input, { method, body }) => {
    if (method === 'PUT' && body instanceof Blob) {
      await staff.sendUploadPart(input, body);
      return new Response(null, { status: 200 });
    }
    if (!input.startsWith(DOCUMENTS)) return new Response(null, { status: 403 });
    const file = await staff.readDocument(input.slice(DOCUMENTS.length));
    return new Response(await file.arrayBuffer(), { headers: { 'content-type': file.type } });
  };
