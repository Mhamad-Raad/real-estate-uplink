'use client';

import {
  isRefusedByApi,
  useCancelTourImport,
  useRefreshListing,
  useRetryMedia,
  useStartTourImport,
  type useTourImport,
  useUplinkApi,
} from '@uplink/api-client';
import { PANO_XML_MAX_BYTES, type TourImport, type TourImportPlan } from '@uplink/contracts';
import { useEffect, useRef, useState } from 'react';
import type { ExportFolder, FolderResult } from './export-folder';
import { type ImportProblem, importProblemOf } from './import-problem';
import type { RoomSender, SentRoom } from './room-sender';
import type { RoomFiles, RoomToSend } from './rooms-to-send';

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

const filesProblemOf = (found: Exclude<RoomFiles, { rooms: unknown }>): ImportProblem =>
  'missing' in found
    ? { kind: 'missing', files: found.missing, example: found.example }
    : { kind: 'too_large', room: found.tooLarge };

/** The rooms this page sends, until it is left or the import ends. */
const useSender = (listingId: string, tourImport: ImportQuery) => {
  const api = useUplinkApi();
  const refreshListing = useRefreshListing(listingId);
  const [sending, setSending] = useState<Sending>();
  const sender = useRef<RoomSender | null>(null);
  const isHere = useRef(false);
  const { data, refetch } = tourImport;
  const runningId = data?.status === 'running' ? data.id : undefined;

  useEffect(() => {
    isHere.current = true;
    const goOn = () => sender.current?.retryAll('offline');
    window.addEventListener('online', goOn);
    return () => {
      isHere.current = false;
      window.removeEventListener('online', goOn);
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

  const onNews = async () => {
    const { error } = await refetch();
    // The house may have been taken from this photographer; reading it again tells.
    if (isRefusedByApi(error)) await refreshListing();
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
    setProblem(filesProblemOf(found));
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
    if (folder.panoXml.size > PANO_XML_MAX_BYTES) {
      setProblem({ kind: 'pano_xml_invalid' });
      return;
    }
    const plan = await start.mutateAsync(await folder.panoXml.text());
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
  const { rooms, isMine, sender, begin, onNews } = useSender(listingId, tourImport);
  const { problem, isReading, pick } = useFolder(listingId, begin);
  const retryMedia = useRetryMedia(listingId);
  return {
    rooms,
    /** This page has the folder of the import under way. */
    hasFolder: isMine,
    problem,
    isReading,
    pick,
    sendAgain: (roomId: string) => sender.current?.retry(roomId),
    sendAllAgain: () => sender.current?.retryAll(),
    /** The worker tries the file it has again. */
    prepareAgain: async (mediaId: string) => {
      await retryMedia.mutateAsync(mediaId).catch(() => undefined);
      await onNews();
    },
  };
};

export type ImportWork = ReturnType<typeof useImportWork>;
