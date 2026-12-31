'use client';

import {
  isRefusedByApi,
  isUplinkApiError,
  type StaffMediaApi,
  useFileArrived,
  useRefreshListingMedia,
  useUplinkApi,
} from '@uplink/api-client';
import { mediaRuleCodes, type SentContentType, type StaffMedia } from '@uplink/contracts';
import { isolate } from '@uplink/i18n';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { refusedRuleOf } from '@/lib/write-error';
import { toast } from '@/ui';
import { checkFile, type UploadKind } from './file-check';
import { sendFile } from '@/lib/uploads/send-file';
import type { UploadProblem } from './upload-problem';
import type { SendRequest, UploadQueue, UploadRow } from './upload-queue';

export type RefusedFile = { readonly name: string; readonly problem: UploadProblem };
type Checked = { readonly file: File; readonly contentType: SentContentType };

type UploadsOptions = {
  readonly listingId: string;
  readonly kind: UploadKind;
  /** The files on the house as last read; undefined until they are. */
  readonly files: readonly StaffMedia[] | undefined;
  /** How many of this kind a house holds. */
  readonly limit: number;
};

const checkAll = async (picked: readonly File[], kind: UploadKind) => {
  const good: Checked[] = [];
  const refused: RefusedFile[] = [];
  for (const file of picked) {
    const result = await checkFile(file, kind);
    if ('problem' in result) refused.push({ name: file.name, problem: result.problem });
    else good.push({ file, contentType: result.contentType });
  }
  return { good, refused };
};

const targetOf = (
  api: StaffMediaApi,
  listingId: string,
  kind: UploadKind,
  { file, contentType }: SendRequest,
) => {
  const sent = { contentType, bytes: file.size };
  const startUpload = () =>
    kind === 'document'
      ? api.startAgreementUpload(listingId, sent)
      : api.startMediaUpload(listingId, { kind, ...sent });
  return { api, startUpload };
};

/** Clears a file from the house that was cancelled, and says so when it stays. */
const useDiscard = (listingId: string) => {
  const { t } = useTranslation();
  const api = useUplinkApi();
  const refresh = useRefreshListingMedia(listingId);
  return async (mediaId: string, file: { name: string; isWhole: boolean }) => {
    try {
      await api.staff.removeMedia(mediaId);
    } catch (error) {
      // A part of a file is cleared by the API after an hour. A whole one may be there to stay, but
      // only a refusal says that it arrived: all its bytes were sent, not always taken.
      const isGone = isUplinkApiError(error) && error.code === 'NOT_FOUND';
      if (file.isWhole && !isGone) {
        toast.error(
          refusedRuleOf(error, mediaRuleCodes) === undefined
            ? t('dashboardUploads.removeProblems.failed')
            : t('dashboardUploads.rows.cancelledLate', { file: isolate(file.name) }),
        );
      }
    }
    refresh();
  };
};

/** The queue of this page, loaded with the first file and closed when the page is left. */
const useQueue = (listingId: string, kind: UploadKind) => {
  const api = useUplinkApi();
  const refresh = useRefreshListingMedia(listingId);
  const arrived = useFileArrived(listingId);
  const discard = useDiscard(listingId);
  const [rows, setRows] = useState<readonly UploadRow[]>([]);
  const queue = useRef<UploadQueue | null>(null);
  const isHere = useRef(false);
  useEffect(() => {
    isHere.current = true;
    return () => {
      isHere.current = false;
      queue.current?.close();
      queue.current = null;
    };
  }, []);

  const open = async (): Promise<UploadQueue | undefined> => {
    const { UploadQueue: Queue } = await import('./upload-queue');
    if (!isHere.current) return undefined;
    queue.current ??= new Queue({
      send: async (request) => {
        try {
          return await sendFile(targetOf(api.staff, listingId, kind, request), request);
        } catch (error) {
          // The house may have been taken from this photographer; reading it again tells.
          if (isRefusedByApi(error)) refresh();
          throw error;
        }
      },
      // The house's own list shows the file from here on.
      onArrived: async (file) => {
        if (file === undefined) refresh();
        else await arrived(file);
      },
      discard: (mediaId, file) => void discard(mediaId, file),
      onChange: setRows,
    });
    return queue.current;
  };
  return { rows, queue, open };
};

type HouseNow = {
  readonly rows: readonly UploadRow[];
  readonly onHouse: readonly StaffMedia[];
  readonly limit: number;
};

/** Places left: what is on the house, and what is on its way and not on the house yet. */
const roomIn = ({ rows, onHouse, limit }: HouseNow) => {
  const ids = new Set(onHouse.map(({ id }) => id));
  const coming = rows.filter(
    ({ state, mediaId }) => state !== 'sent' && (mediaId === undefined || !ids.has(mediaId)),
  );
  return limit - onHouse.filter(({ status }) => status !== 'failed').length - coming.length;
};

/** Puts the files in the queue while there is room, and answers the ones it did not take. */
const addAll = (queue: UploadQueue, good: readonly Checked[], house: HouseNow) => {
  // A file that was sent and then removed from the house may be sent again.
  for (const { id, state, mediaId } of house.rows) {
    if (state === 'sent' && !house.onHouse.some((file) => file.id === mediaId)) queue.remove(id);
  }
  let left = roomIn(house);
  return good.flatMap((checked): RefusedFile[] => {
    const { name } = checked.file;
    if (left <= 0) return [{ name, problem: 'too_many_files' }];
    if (!queue.add(checked)) return [{ name, problem: 'duplicate' }];
    left -= 1;
    return [];
  });
};

/** Picking files and sending them, for one kind of file on one house. */
export const useUploads = ({ listingId, kind, files, limit }: UploadsOptions) => {
  const { rows, queue, open } = useQueue(listingId, kind);
  const [refused, setRefused] = useState<readonly RefusedFile[]>([]);
  const [isLoadFailed, setIsLoadFailed] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const isSending = rows.some(({ state }) => state === 'waiting' || state === 'sending');
  useLeaveGuard(isSending);

  const onHouse = (files ?? []).filter((file) => file.kind === kind);

  const pick = async (picked: readonly File[]) => {
    if (picked.length === 0) return;
    setRefused([]);
    setIsLoadFailed(false);
    setIsChecking(true);
    const { good, refused: wrong } = await checkAll(picked, kind);
    try {
      const target = good.length === 0 ? undefined : await open();
      setRefused([
        ...wrong,
        ...(target === undefined ? [] : addAll(target, good, { rows, onHouse, limit })),
      ]);
    } catch {
      setRefused(wrong);
      setIsLoadFailed(true);
    } finally {
      setIsChecking(false);
    }
  };

  return {
    rows,
    refused,
    isLoadFailed,
    isChecking,
    isSending,
    pick,
    dismiss: () => {
      setRefused([]);
    },
    retry: (id: string) => queue.current?.retry(id),
    retryAll: () => queue.current?.retryAll(),
    cancel: (id: string) => queue.current?.remove(id),
  };
};

export type Uploads = ReturnType<typeof useUploads>;
