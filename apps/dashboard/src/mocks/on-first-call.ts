import { UplinkApiError } from '@uplink/api-client';

/** Loads something once for everyone who asks; after a failure the next one who asks tries again. */
export const loadOnce = <Loaded>(load: () => Promise<Loaded>): (() => Promise<Loaded>) => {
  let loading: Promise<Loaded> | undefined;
  return () => {
    loading ??= load().catch(() => {
      loading = undefined;
      throw new UplinkApiError('NETWORK', 'The script of this API did not load');
    });
    return loading;
  };
};

const call = (api: object, name: string, args: readonly unknown[]): unknown => {
  const method: unknown = Reflect.get(api, name);
  if (typeof method !== 'function') throw new TypeError(`This API has no method "${name}"`);
  return Reflect.apply(method, api, args);
};

/**
 * Stands in for an API whose code is loaded with the first call of a method, so a page that never
 * calls it never downloads it. For APIs of asynchronous methods only: every call already waits.
 */
export const onFirstCall = <Api extends object>(load: () => Promise<Api>): Api =>
  new Proxy({} as Api, {
    get: (own, name) => {
      if (typeof name === 'string' && !Reflect.has(own, name)) {
        const method = async (...args: readonly unknown[]) => call(await load(), name, args);
        Reflect.set(own, name, method);
      }
      return Reflect.get(own, name) as unknown;
    },
  });
