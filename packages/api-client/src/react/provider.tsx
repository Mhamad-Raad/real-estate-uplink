'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, type ReactNode, use, useState } from 'react';
import { isRetryable } from '../errors.ts';
import type { UplinkApi } from '../port.ts';

const MAX_RETRIES = 3;

/** Retries network and server trouble with backoff; never a request that was refused. */
export const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        retry: (failures, error) => failures < MAX_RETRIES && isRetryable(error),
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
