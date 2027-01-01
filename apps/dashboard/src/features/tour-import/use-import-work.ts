'use client';

import {
  useCancelTourImport,
  useRetryMedia,
  useStartTourImport,
  type useTourImport,
  useUplinkApi,
} from '@uplink/api-client';
import { PANO_XML_MAX_BYTES, type TourImport, type TourImportPlan } from '@uplink/contracts';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { toast } from '@/ui';
import type { ExportFolder, FolderResult } from './export-folder';
import { type ImportProblem, importProblemOf } from './import-problem';
import type { RoomSender, SentRoom } from './room-sender';
import type { RoomFiles, RoomToSend } from './rooms-to-send';
import { useProblemWords } from './use-words';

type ImportQuery = ReturnType<typeof useTourImport>;
type Sending = { readonly importId: string; readonly rooms: ReadonlyMap<string, SentRoom> };

const NOTHING_SENT: ReadonlyMap<string, SentRoom> = new Map();

/** Nothing of it was sent yet, so nothing is lost when it is dropped again. */
const isUntouched = ({ rooms }: TourImport) =>
  rooms.every(({ status, mediaId }) => status === 'waiting' && mediaId === null);

const arrivedIn = ({ rooms }: TourImport) =>
  new Set(
    rooms.filter(({ status }) => status === 'processing' || status === 'ready').map(({ id }) => id),
  );

const filesProblemOf = (
  found: Exclude<RoomFiles, { rooms: unknown }>,
  plan: TourImport,
): ImportProblem =>
  'missing' in found
    ? {
        kind: isUntouched(plan) ? 'missing' : 'missing_more',
        files: found.missing,
        example: found.example,
      }
    : { kind: 'too_large', room: found.tooLarge };

/**
 * Sends the rooms again that lost the connection: when the browser is back online, when the import
 * can be read again after a failure, and after any newer read, as a short drop may pass unseen.
 */
const useGoOn = (
  { isError, failureCount, dataUpdatedAt }: ImportQuery,
  sender: RefObject<RoomSender | null>,
) => {
  useEffect(() => {
    const onOnline = () => sender.current?.goOn();
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
    };
  }, [sender]);
  const isLost = isError || failureCount > 0;
  const wasLost = useRef(isLost);
  useEffect(() => {
    if (!isLost) sender.current?.goOn(wasLost.current ? undefined : dataUpdatedAt);
    wasLost.current = isLost;
  }, [sender, isLost, dataUpdatedAt]);
};

/** The rooms this page sends, until it is left or the import ends. */
const useSender = (tourImport: ImportQuery) => {
  const api = useUplinkApi();
  const [sending, setSending] = useState<Sending>();
  const sender = useRef<RoomSender | null>(null);
  const isHere = useRef(false);
  const { data, refetch } = tourImport;
  const runningId = data?.status === 'running' ? data.id : undefined;

  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
      sender.current?.close();
      sender.current = null;
    };
  }, []);

  useEffect(() => {
    // Ended here or elsewhere: what is still going up is for nothing.
    if (sending === undefined || runningId === sending.importId) return;
    sender.current?.close();
    sender.current = null;
  }, [runningId, sending]);
  // After the effect above: the read that tells of the end sends nothing more.
  useGoOn(tourImport, sender);

  const onNews = async () => {
    await refetch();
  };

  const begin = async (plan: TourImport, rooms: readonly RoomToSend[]) => {
    const { RoomSender: Sender } = await import('./room-sender');
    if (!isHere.current) return;
    sender.current?.close();
    sender.current = new Sender({
      api: api.staff,
      importId: plan.id,
      rooms,
      arrived: arrivedIn(plan),
      onChange: (next) => {
        setSending({ importId: plan.id, rooms: next });
      },
      onNews,
    });
    sender.current.start();
  };

  const isMine = sending !== undefined && sending.importId === runningId;
  return { rooms: isMine ? sending.rooms : NOTHING_SENT, isMine, sender, begin, onNews };
};

/** Reads the picked folder, asks the API what it wants of it, and finds those files. */
const useFolder = (
  listingId: string,
  begin: (plan: TourImport, rooms: readonly RoomToSend[]) => Promise<void>,
) => {
  const start = useStartTourImport(listingId);
  const cancel = useCancelTourImport(listingId);
  const [problem, setProblem] = useState<ImportProblem>();
  const [isReading, setIsReading] = useState(false);

  const findFiles = async (folder: ExportFolder, plan: TourImportPlan) => {
    const { findRoomFiles } = await import('./rooms-to-send');
    const found = await findRoomFiles(folder, plan);
    if ('rooms' in found) return found.rooms;
    setProblem(filesProblemOf(found, plan.import));
    // If this fails, the page shows it as an import that can be stopped.
    if (isUntouched(plan.import)) await cancel.mutateAsync(plan.import.id).catch(() => undefined);
    return undefined;
  };

  const read = async (find: () => FolderResult | Promise<FolderResult>) => {
    const result = await find();
    if ('problem' in result) {
      setProblem({ kind: result.problem });
      return;
    }
    const { folder } = result;
    // The size first: a file this large is not read at all.
    const panoXml = folder.panoXml.size > PANO_XML_MAX_BYTES ? '' : await folder.panoXml.text();
    if (panoXml.trim() === '') {
      setProblem({ kind: 'pano_xml_invalid' });
      return;
    }
    const plan = await start.mutateAsync(panoXml);
    const rooms = await findFiles(folder, plan);
    if (rooms !== undefined) await begin(plan.import, rooms);
  };

  const pick = async (find: () => FolderResult | Promise<FolderResult>) => {
    if (isReading) return;
    setProblem(undefined);
    setIsReading(true);
    try {
      await read(find);
    } catch (error) {
      setProblem(importProblemOf(error));
    } finally {
      setIsReading(false);
    }
  };
  return { problem, isReading, pick };
};

/** Adding a tour from a folder on this page: picking it, sending its rooms, trying again. */
export const useImportWork = (listingId: string, tourImport: ImportQuery) => {
  const { rooms, isMine, sender, begin, onNews } = useSender(tourImport);
  const { problem, isReading, pick } = useFolder(listingId, begin);
  const retryMedia = useRetryMedia(listingId);
  const problemWords = useProblemWords();
  return {
    rooms,
    /** When the import on screen was read. */
    readAt: tourImport.dataUpdatedAt,
    /** This page has the folder of the import under way. */
    hasFolder: isMine,
    problem,
    isReading,
    pick,
    sendAgain: (roomId: string) => sender.current?.retry(roomId),
    sendAllAgain: () => sender.current?.retryAll(),
    /** The worker tries the file it has again. */
    prepareAgain: async (mediaId: string) => {
      try {
        await retryMedia.mutateAsync(mediaId);
      } catch (error) {
        toast.error(problemWords(importProblemOf(error)));
      }
      void onNews();
    },
  };
};

export type ImportWork = ReturnType<typeof useImportWork>;
