import {
  changeTourStatusRequestSchema,
  publicTourQuerySchema,
  saveTourRequestSchema,
  startTourImportRequestSchema,
  startTourRoomUploadRequestSchema,
  tourImportActionRequestSchema,
} from '@uplink/contracts';
import type { UplinkApi } from '../../src/port.ts';
import { parsed, type Route } from './sample-server.ts';

export const TOUR_IMPORT_ROUTE =
  /^\/v1\/staff\/tour-imports\/([^/]+)(?:\/rooms\/([^/]+))?\/([a-z]+)$/;
const segment = (url: URL, index: number) =>
  decodeURIComponent(url.pathname.split('/')[index] ?? '');
/** The house, the import or the public code: all sit at the same place of their address. */
const idIn = (url: URL) => segment(url, 4);
const HOUSE = '/v1/staff/listings/:id/tour';
const IMPORT = '/v1/staff/tour-imports/:id';

/** The tour routes of the stand-in API. */
export const tourRoutes = ({ staff, public: customer }: UplinkApi): Record<string, Route> => ({
  'GET /v1/public/listings/:code/tour': (_, url) => {
    const query = Object.fromEntries(url.searchParams);
    return customer.getTour(idIn(url), parsed(publicTourQuerySchema, query).locale);
  },
  [`GET ${HOUSE}`]: (_, url) => staff.getTour(idIn(url)),
  [`PUT ${HOUSE}`]: (body, url) => staff.saveTour(idIn(url), parsed(saveTourRequestSchema, body)),
  [`POST ${HOUSE}/status`]: (body, url) =>
    staff.changeTourStatus(idIn(url), parsed(changeTourStatusRequestSchema, body)),
  [`GET ${HOUSE}/import`]: (_, url) => staff.getTourImport(idIn(url)),
  [`POST ${HOUSE}/imports`]: (body, url) =>
    staff.startTourImport(idIn(url), parsed(startTourImportRequestSchema, body)),
  [`POST ${IMPORT}/cancel`]: (body, url) => {
    parsed(tourImportActionRequestSchema, body);
    return staff.cancelTourImport(idIn(url));
  },
  [`POST ${IMPORT}/upload`]: (body, url) =>
    staff.startTourRoomUpload(
      idIn(url),
      segment(url, 6),
      parsed(startTourRoomUploadRequestSchema, body),
    ),
});
