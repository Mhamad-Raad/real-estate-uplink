'use client';

import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, use, useCallback, useState } from 'react';
import { isRetryable, isUplinkApiError } from '../errors.ts';
import type { UplinkApi } from '../port.ts';

const MAX_RETRIES = 3;
const MAX_DELAY_MS = 30_000;

/** How long the API asked us to wait (rate limit, busy server), if it said. */
const waitAsked = (error: unknown) =>
  isUplinkApiError(error) ? error.retryAfterSeconds : undefined;

/** A wait longer than a screen can sensibly show a loader for is not retried. */
const isWorthRetrying = (error: unknown) =>
  isRetryable(error) && (waitAsked(error) ?? 0) * 1000 <= MAX_DELAY_MS;

/** Whether a read that failed this many times before is tried again by itself. */
export const shouldRetry = (failures: number, error: unknown) =>
  failures < MAX_RETRIES && isWorthRetrying(error);

/**
 * Retries network and server trouble with backoff, after the wait the API asked for; never a
 * request that was refused.
 */
export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        retry: shouldRetry,
        retryDelay: (failures, error) =>
          Math.min((waitAsked(error) ?? 2 ** failures) * 1000, MAX_DELAY_MS),
      },
      mutations: { retry: false },
    },
  });

const UplinkApiContext = createContext<UplinkApi | null>(null);

type UplinkApiProviderProps = {
  readonly api: UplinkApi;
  /** Tests pass their own; apps get one that lives as long as the provider. */
  readonly queryClient?: QueryClient;
  readonly children: ReactNode;
};

export const UplinkApiProvider = ({ api, queryClient, children }: UplinkApiProviderProps) => {
  const [ownClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient ?? ownClient}>
      <UplinkApiContext value={api}>{children}</UplinkApiContext>
    </QueryClientProvider>
  );
};

/** The API the screens talk to. Hooks use it; screens use the hooks. */
export const useUplinkApi = (): UplinkApi => {
  const api = use(UplinkApiContext);
  if (!api) throw new Error('useUplinkApi needs an UplinkApiProvider above it.');
  return api;
};

/** Drops every answer kept in memory, for when the next person must not find them. */
export const useForgetAnswers = () => {
  const client = useQueryClient();
  return useCallback(() => {
    client.clear();
  }, [client]);
};
