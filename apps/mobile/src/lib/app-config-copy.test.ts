import { queryKeys } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import { type AppConfig, appConfigSchema } from '@uplink/contracts';
import { createSamples } from '@uplink/contracts/samples';
import { createAppQueryClient, keepAppConfig, readAppConfigCopy } from './app-config-copy';
import { storage } from './storage';

const KEY = 'app-config';
const config: AppConfig = createSamples().appConfig;

const store = (value: unknown) => {
  storage.set(KEY, JSON.stringify(value));
};

beforeEach(() => {
  storage.clearAll();
});
afterEach(() => {
  jest.restoreAllMocks();
});

describe('the copy of the app config', () => {
  it('keeps every fresh answer, and reads it back the same', async () => {
    const api = keepAppConfig(createSampleApi());
    const fresh = await api.public.getAppConfig();
    expect(readAppConfigCopy()).toEqual(fresh);
  });

  it('holds only what the API tells everyone', async () => {
    await keepAppConfig(createSampleApi()).public.getAppConfig();
    expect(storage.getAllKeys()).toEqual([KEY]);
    const kept: unknown = JSON.parse(storage.getString(KEY) ?? '');
    expect(Object.keys(kept ?? {}).sort()).toEqual(Object.keys(appConfigSchema.shape).sort());
  });

  it('leaves the last good copy when a later answer fails', async () => {
    const sample = createSampleApi();
    const api = keepAppConfig(sample);
    const good = await api.public.getAppConfig();
    sample.controls.setFailure('RATE_LIMITED');
    await expect(api.public.getAppConfig()).rejects.toMatchObject({ code: 'RATE_LIMITED' });
    expect(readAppConfigCopy()).toEqual(good);
  });

  it('still gives the fresh answer when the phone cannot store it, and reports why', async () => {
    const full = new Error('The disk is full');
    jest.spyOn(storage, 'set').mockImplementation(() => {
      throw full;
    });
    const handler = jest.fn();
    jest.spyOn(ErrorUtils, 'getGlobalHandler').mockReturnValue(handler);
    const fresh = await keepAppConfig(createSampleApi()).public.getAppConfig();
    expect(fresh.cities.length).toBeGreaterThan(0);
    // Not fatal: the app goes on.
    expect(handler).toHaveBeenCalledWith(full, false);
  });

  it("never shows one server's numbers and cities in an app that talks to another", async () => {
    const [first, second] = ['https://one.example.com', 'https://two.example.com'];
    await keepAppConfig(createSampleApi(), first).public.getAppConfig();
    expect(readAppConfigCopy(first)).toBeDefined();
    expect(readAppConfigCopy(second)).toBeUndefined();
    expect(readAppConfigCopy(undefined)).toBeUndefined();
  });

  const fromOldApp = { ...config, exchangeRate: undefined };
  it.each([
    ['an old app version, without a field we need now', JSON.stringify(fromOldApp)],
    ['a newer app version, with a field we do not know', JSON.stringify({ ...config, extra: 1 })],
    ['a config with no cities', JSON.stringify({ ...config, cities: [] })],
    ['a broken write', JSON.stringify(config).slice(0, 80)],
    ['another kind of value', 'null'],
    ['nothing', ''],
  ])('drops the copy of %s', (_, text) => {
    storage.set(KEY, text);
    expect(readAppConfigCopy()).toBeUndefined();
    expect(storage.contains(KEY)).toBe(false);
  });

  it('starts the app with the copy, already due for a refresh', () => {
    store(config);
    const client = createAppQueryClient();
    const key = queryKeys.public.appConfig();
    expect(client.getQueryData(key)).toEqual(config);
    expect(client.getQueryState(key)?.dataUpdatedAt).toBe(0);
    client.clear();
  });

  it('starts empty when there is no copy', () => {
    const client = createAppQueryClient();
    expect(client.getQueryState(queryKeys.public.appConfig())).toBeUndefined();
  });
});
