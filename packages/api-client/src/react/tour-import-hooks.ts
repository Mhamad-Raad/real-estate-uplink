'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { TourImport } from '@uplink/contracts';
import { useEffect, useRef, useState } from 'react';
import { queryKeys } from '../query-keys.ts';
import { createPauses, roomsOnTheirWay } from './media-pauses.ts';
import { useUplinkApi } from './provider.tsx';
import { keepAnswer } from './record-cache.ts';

/** When the import this reader saw running ends: the house's tour, files and history are new then. */
const useRefreshOnEnd = (listingId: string, tourImport: TourImport | null | undefined) => {
  const client = useQueryClient();
  const sawRunning = useRef(false);
  const status = tourImport?.status;
  useEffect(() => {
    if (status === undefined) return;
    if (status === 'running') {
      sawRunning.current = true;
      return;
    }
    if (!sawRunning.current) return;
    sawRunning.current = false;
    for (const queryKey of [
      queryKeys.staff.tour(listingId),
      queryKeys.staff.listing(listingId),
      queryKeys.staff.listings(),
      queryKeys.staff.listingMedia(listingId),
      queryKeys.staff.activity(),
    ]) {
      void client.invalidateQueries({ queryKey });
    }
  }, [client, listingId, status]);
};

/**
 * The house's import, read again while it runs: soon while a room is being worked on, seldom
 * otherwise. When it ends, the tour, the house and its files are read again too.
 */
export const useTourImport = (listingId: string) => {
  const api = useUplinkApi();
  const [pauseFor] = useState(createPauses);
  const query = useQuery({
    queryKey: queryKeys.staff.tourImport(listingId),
    queryFn: ({ signal }) => api.staff.getTourImport(listingId, { signal }),
    refetchInterval: ({ state: { data, error } }) =>
      pauseFor({ data: roomsOnTheirWay(data), error }, Date.now()),
  });
  useRefreshOnEnd(listingId, query.data);
  return query;
};

/**
 * A write to the import, as the other staff writes: it never waits for reads, and offline it fails
 * at once. The import is read again whatever the answer: it may never have been read before, and a
 * refusal means what is on screen is old.
 */
const useImportWrite = <Variables, Result>(
  listingId: string,
  write: (variables: Variables) => Promise<Result>,
  importOf: (result: Result) => TourImport,
) => {
  const client = useQueryClient();
  const queryKey = queryKeys.staff.tourImport(listingId);
  return useMutation({
    networkMode: 'always',
    mutationFn: write,
    onSuccess: (result) => keepAnswer(client, queryKey, importOf(result)),
    onSettled: () => {
      void client.invalidateQueries({ queryKey });
    },
  });
};

/** Starts or goes on with an import; its answer says which files each room needs. */
export const useStartTourImport = (listingId: string) => {
  const api = useUplinkApi();
  return useImportWrite(
    listingId,
    (panoXml: string) => api.staff.startTourImport(listingId, { panoXml }),
    (plan) => plan.import,
  );
};

export const useCancelTourImport = (listingId: string) => {
  const api = useUplinkApi();
  return useImportWrite(
    listingId,
    (importId: string) => api.staff.cancelTourImport(importId),
    (ended) => ended,
  );
};
