import {
  documentLinkSchema,
  mediaUploadLinksSchema,
  mediaUploadSchema,
  staffMediaSchema,
} from '@uplink/contracts';
import { z } from 'zod';
import type { StaffMediaApi } from '../port.ts';
import { type FetchLike, type HttpClient, route } from './http-client.ts';
import { readPrivateFile, sendPart } from './storage.ts';

const filesSchema = z.array(staffMediaSchema);
/** The API joins the parts in storage before it answers, and gives each step of that 25 seconds. */
const COMPLETE_TIMEOUT_MS = 90_000;

const houseAt = (id: string, rest: string) =>
  `/v1/staff/listings/${encodeURIComponent(id)}/${rest}`;
const fileAt = (id: string, rest = '') => `/v1/staff/media/${encodeURIComponent(id)}${rest}`;

export const httpMediaApi = (client: HttpClient, storageFetch?: FetchLike): StaffMediaApi => {
  const start = route(client, 'POST', mediaUploadSchema);
  return {
    listListingMedia: (listingId, options) =>
      route(client, 'GET', filesSchema)(houseAt(listingId, 'media'), undefined, options),
    startMediaUpload: (listingId, request, options) =>
      start(houseAt(listingId, 'media/uploads'), request, options),
    startAgreementUpload: (listingId, request, options) =>
      start(houseAt(listingId, 'agreement/uploads'), request, options),
    renewUploadLinks: (mediaId, options) =>
      route(client, 'POST', mediaUploadLinksSchema)(fileAt(mediaId, '/links'), {}, options),
    sendUploadPart: (url, part, options) => sendPart(storageFetch, url, part, options),
    completeUpload: (mediaId, options) =>
      client.call({
        method: 'POST',
        path: fileAt(mediaId, '/complete'),
        body: {},
        answer: staffMediaSchema,
        timeoutMs: COMPLETE_TIMEOUT_MS,
        signal: options?.signal,
      }),
    retryMedia: (mediaId, options) =>
      route(client, 'POST', staffMediaSchema)(fileAt(mediaId, '/retry'), {}, options),
    removeMedia: async (mediaId, options) => {
      // Answers 204 with no body.
      await route(client, 'DELETE', z.undefined())(fileAt(mediaId), undefined, options);
    },
    readDocument: async (mediaId, options) => {
      const open = route(client, 'GET', documentLinkSchema);
      const { url } = await open(fileAt(mediaId, '/document'), undefined, options);
      return readPrivateFile(storageFetch, url, options);
    },
  };
};
