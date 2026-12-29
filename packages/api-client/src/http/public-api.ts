import { appConfigSchema, areaSchema } from '@uplink/contracts';
import { z } from 'zod';
import type { PublicApi } from '../port.ts';
import type { HttpClient } from './http-client.ts';

/** The public routes the API has so far; the rest of `PublicApi` follows as its routes land. */
export type HttpPublicMethods = 'getAppConfig' | 'listAreas';

const areasSchema = z.array(areaSchema);

export const httpPublicApi = ({ call }: HttpClient): Pick<PublicApi, HttpPublicMethods> => ({
  getAppConfig: (options) =>
    call({
      method: 'GET',
      path: '/v1/public/app-config',
      answer: appConfigSchema,
      signal: options?.signal,
    }),
  listAreas: (cityId, options) =>
    call({
      method: 'GET',
      path: '/v1/public/areas',
      query: { cityId },
      answer: areasSchema,
      signal: options?.signal,
    }),
});
