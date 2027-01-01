import {
  mediaUploadSchema,
  staffTourSchema,
  tourImportPlanSchema,
  tourImportSchema,
} from '@uplink/contracts';
import type { StaffApi, StaffTourImportApi } from '../port.ts';
import { type HttpClient, route } from './http-client.ts';

export type HttpTourMethods =
  keyof StaffTourImportApi | 'getTour' | 'saveTour' | 'changeTourStatus';

const tourOf = (listingId: string, rest = '') =>
  `/v1/staff/listings/${encodeURIComponent(listingId)}/tour${rest}`;
const importAt = (id: string, rest: string) =>
  `/v1/staff/tour-imports/${encodeURIComponent(id)}${rest}`;

export const httpToursApi = (client: HttpClient): Pick<StaffApi, HttpTourMethods> => ({
  getTour: (listingId, options) =>
    route(client, 'GET', staffTourSchema.nullable())(tourOf(listingId), undefined, options),
  saveTour: (listingId, request, options) =>
    route(client, 'PUT', staffTourSchema)(tourOf(listingId), request, options),
  changeTourStatus: (listingId, request, options) =>
    route(client, 'POST', staffTourSchema)(tourOf(listingId, '/status'), request, options),
  getTourImport: (listingId, options) =>
    route(client, 'GET', tourImportSchema.nullable())(
      tourOf(listingId, '/import'),
      undefined,
      options,
    ),
  startTourImport: (listingId, request, options) =>
    route(client, 'POST', tourImportPlanSchema)(tourOf(listingId, '/imports'), request, options),
  cancelTourImport: (importId, options) =>
    route(client, 'POST', tourImportSchema)(importAt(importId, '/cancel'), {}, options),
  startTourRoomUpload: (importId, roomId, request, options) =>
    route(client, 'POST', mediaUploadSchema)(
      importAt(importId, `/rooms/${encodeURIComponent(roomId)}/upload`),
      request,
      options,
    ),
});
