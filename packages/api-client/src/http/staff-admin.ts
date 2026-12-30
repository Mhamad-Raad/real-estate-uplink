import {
  acceptedResponseSchema,
  staffAreaSchema,
  staffMemberSchema,
  staffSettingsSchema,
} from '@uplink/contracts';
import { z } from 'zod';
import type { StaffApi } from '../port.ts';
import { type HttpClient, route } from './http-client.ts';
import { httpListingsApi, type HttpListingMethods } from './staff-listings.ts';

/** The staff routes the API has so far; the rest of `StaffApi` follows as its routes land. */
export type HttpStaffMethods =
  | HttpListingMethods
  | 'listAreas'
  | 'createArea'
  | 'updateArea'
  | 'setAreaArchived'
  | 'inviteStaff'
  | 'updateStaff'
  | 'sendPasswordLink'
  | 'getSettings'
  | 'updateSettings';

const staffAreasSchema = z.array(staffAreaSchema);
const AREAS = '/v1/staff/areas';
const TEAM = '/v1/staff/team';
const SETTINGS = '/v1/staff/settings';
const at = (base: string, id: string, rest = '') => `${base}/${encodeURIComponent(id)}${rest}`;

const areaCalls = (
  client: HttpClient,
): Pick<StaffApi, HttpStaffMethods & `${string}Area${string}`> => {
  const saved = (method: 'POST' | 'PUT') => route(client, method, staffAreaSchema);
  return {
    listAreas: (query, options) =>
      client.call({
        method: 'GET',
        path: AREAS,
        query: { cityId: query.cityId },
        answer: staffAreasSchema,
        signal: options?.signal,
      }),
    createArea: (request, options) => saved('POST')(AREAS, request, options),
    updateArea: (id, request, options) => saved('PUT')(at(AREAS, id), request, options),
    setAreaArchived: (id, request, options) =>
      saved('POST')(at(AREAS, id, '/archive'), request, options),
  };
};

export const httpStaffApi = (client: HttpClient): Pick<StaffApi, HttpStaffMethods> => ({
  ...areaCalls(client),
  ...httpListingsApi(client),
  inviteStaff: (request, options) =>
    route(client, 'POST', staffMemberSchema)(TEAM, request, options),
  updateStaff: (id, request, options) =>
    route(client, 'PATCH', staffMemberSchema)(at(TEAM, id), request, options),
  sendPasswordLink: async (id, options) => {
    await route(client, 'POST', acceptedResponseSchema)(
      at(TEAM, id, '/password-link'),
      {},
      options,
    );
  },
  getSettings: (options) => route(client, 'GET', staffSettingsSchema)(SETTINGS, undefined, options),
  updateSettings: (request, options) =>
    route(client, 'PUT', staffSettingsSchema)(SETTINGS, request, options),
});
