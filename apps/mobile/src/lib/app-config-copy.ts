import {
  createQueryClient,
  onlineManager,
  queryKeys,
  shouldRetry,
  type UplinkApi,
} from '@uplink/api-client';
import { type AppConfig, appConfigSchema } from '@uplink/contracts';
import { configuredApiUrl } from './configured-api';
import { reportError } from './report-error';
import { storage } from './storage';

/** The last good app config: our own numbers, cities and settings, the same for everyone. */
const KEY = 'app-config';

/** A key for each API, so a build for another one never shows the numbers and cities of the last. */
const keyFor = (apiUrl: string | undefined) => (apiUrl === undefined ? KEY : `${KEY} ${apiUrl}`);

const safeJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch (error) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
};

/** The kept copy, or undefined. One that another app version wrote, or that broke, is dropped. */
export const readAppConfigCopy = (apiUrl = configuredApiUrl): AppConfig | undefined => {
  const key = keyFor(apiUrl);
  const stored = storage.getString(key);
  if (stored === undefined) return undefined;
  const parsed = appConfigSchema.safeParse(safeJson(stored));
  if (parsed.success) return parsed.data;
  storage.remove(key);
  return undefined;
};

const writeCopy = (key: string, config: AppConfig) => {
  try {
    storage.set(key, JSON.stringify(config));
  } catch (error) {
    // A phone with no space left keeps the copy it has. The fresh config is still used, as it may
    // hold a new number or ask for an update, so this is reported and not thrown.
    reportError(error);
  }
};

/** The same API, which also keeps every app config it answers with on the phone. */
export const keepAppConfig = <Api extends UplinkApi>(api: Api, apiUrl = configuredApiUrl): Api => ({
  ...api,
  public: {
    ...api.public,
    getAppConfig: async (options) => {
      const config = await api.public.getAppConfig(options);
      writeCopy(keyFor(apiUrl), config);
      return config;
    },
  },
});

/**
 * A phone with no internet still asks, once, and gets the error the screens show with "Try again".
 * By default a read or a sent form would wait without a word until the internet is back.
 */
const askOffline = (client: ReturnType<typeof createQueryClient>) => {
  const { queries, mutations } = client.getDefaultOptions();
  client.setDefaultOptions({
    queries: {
      ...queries,
      networkMode: 'always',
      refetchOnReconnect: true,
      retry: (failures, error) => onlineManager.isOnline() && shouldRetry(failures, error),
    },
    mutations: { ...mutations, networkMode: 'always' },
  });
};

/**
 * The app's query client. It starts with the kept config, so the first screen never waits for a slow
 * or busy server. The copy counts as old, so the first screen also asks for a fresh one.
 */
export const createAppQueryClient = () => {
  const client = createQueryClient();
  askOffline(client);
  const copy = readAppConfigCopy();
  if (copy) client.setQueryData(queryKeys.public.appConfig(), copy, { updatedAt: 0 });
  return client;
};
