import 'server-only';

// Pages that render data on the server get the API here; only `src/mocks` knows which adapter it is.
export { getServerApi } from '@/mocks/server-api';
