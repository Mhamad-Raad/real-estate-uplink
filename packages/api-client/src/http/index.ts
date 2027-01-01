import { createHttpClient, type HttpClientOptions } from './http-client.ts';
import { httpPublicApi } from './public-api.ts';
import { httpStaffApi } from './staff-admin.ts';
import { httpStaffAuth } from './staff-auth.ts';
import { httpMediaApi } from './staff-media.ts';
import { httpToursApi } from './staff-tours.ts';

/**
 * The API over HTTP, for the routes it has so far. Apps add the parts still on the sample
 * adapter until every route lands (`createSampleApi`).
 */
export const createHttpApi = (options: HttpClientOptions) => {
  const client = createHttpClient(options);
  return {
    public: httpPublicApi(client),
    staff: {
      ...httpStaffApi(client),
      ...httpMediaApi(client, options.storageFetch),
      ...httpToursApi(client),
    },
    auth: httpStaffAuth(client),
  };
};

export type HttpApi = ReturnType<typeof createHttpApi>;

export {
  createHttpClient,
  type FetchLike,
  type HttpCall,
  type HttpClient,
  type HttpClientOptions,
} from './http-client.ts';
export { httpPublicApi, type HttpPublicMethods } from './public-api.ts';
export { httpStaffApi, type HttpStaffMethods } from './staff-admin.ts';
export { httpStaffAuth } from './staff-auth.ts';
