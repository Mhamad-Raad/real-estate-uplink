'use client';

import type { useTourImport } from '@uplink/api-client';
import { type RefObject, useEffect, useRef } from 'react';
import type { RoomSender } from './room-sender';

type ImportQuery = Pick<ReturnType<typeof useTourImport>, 'dataUpdatedAt' | 'refetch'>;

const HIDDEN_READ_MS = 15_000;

/**
 * Reads the import slowly while the tab is hidden, as React Query rests then, and someone who sends
 * a tour looks at something else meanwhile. A read is what tells that a lost connection is back.
 */
const useReadsWhileHidden = (isNeeded: boolean, refetch: ImportQuery['refetch']) => {
  const latest = useRef(refetch);
  useEffect(() => {
    latest.current = refetch;
  });
  useEffect(() => {
    if (!isNeeded) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'hidden') void latest.current();
    }, HIDDEN_READ_MS);
    return () => {
      clearInterval(timer);
    };
  }, [isNeeded]);
};

/**
 * Sends the rooms again that lost the connection: at once when the browser is back online, and after
 * each newer read of the import, with the sender's growing pauses, as a drop may pass unseen.
 */
export const useGoOn = (
  { dataUpdatedAt, refetch }: ImportQuery,
  sender: RefObject<Pick<RoomSender, 'goOn'> | null>,
  hasRooms: boolean,
) => {
  useReadsWhileHidden(hasRooms, refetch);
  useEffect(() => {
    const onOnline = () => sender.current?.goOn();
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
    };
  }, [sender]);
  useEffect(() => {
    sender.current?.goOn(dataUpdatedAt);
  }, [sender, dataUpdatedAt]);
};
