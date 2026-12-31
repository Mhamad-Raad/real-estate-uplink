import { isUplinkApiError, type StaffMediaApi, UplinkApiError } from '@uplink/api-client';
import {
  type MediaContentType,
  type MediaRuleCode,
  mediaRuleCodes,
  type MediaUploadLinks,
  type StaffMedia,
} from '@uplink/contracts';
import { refusedRuleOf } from '@/lib/write-error';
import type { UploadKind } from './file-check';

type Target = {
  readonly api: StaffMediaApi;
  readonly listingId: string;
  readonly kind: UploadKind;
};

type FileToSend = {
  readonly file: File;
  readonly contentType: MediaContentType;
  /** An upload that began before: it goes on with the parts that are missing. */
  readonly mediaId?: string;
  readonly signal: AbortSignal;
  readonly onStarted: (mediaId: string) => void;
  readonly onProgress: (bytes: number) => void;
};

type Links = Pick<MediaUploadLinks, 'partSize' | 'parts'>;
/** Rounds of new links that got no part through before a file is given up. */
const IDLE_ROUNDS = 2;

const broke = (error: unknown, rule: MediaRuleCode) =>
  refusedRuleOf(error, mediaRuleCodes) === rule;

/** The link ran out, or the line broke; storage may even drop the reason of a refusal. */
const mayNeedNewLinks = (error: unknown) =>
  isUplinkApiError(error) && (error.code === 'FORBIDDEN' || error.code === 'NETWORK');

/** New links were refused too. That is trouble at the storage, not a role that may not send. */
const storageTrouble = (error: unknown) =>
  isUplinkApiError(error) && error.code === 'FORBIDDEN'
    ? new UplinkApiError('INTERNAL', 'The storage refused new links')
    : error;

/** Not cancelled halfway: only with the answer in hand is there an id to clear it by. */
const start = async ({ api, listingId, kind }: Target, send: FileToSend) => {
  const sent = { contentType: send.contentType, bytes: send.file.size };
  const upload = await (kind === 'document'
    ? api.startAgreementUpload(listingId, sent)
    : api.startMediaUpload(listingId, { kind, ...sent }));
  send.onStarted(upload.media.id);
  return { id: upload.media.id, links: upload };
};

/** The upload to send to; undefined when the API already has the whole file. */
const open = async (target: Target, send: FileToSend) => {
  const { mediaId, signal } = send;
  if (mediaId === undefined) return start(target, send);
  try {
    return { id: mediaId, links: await target.api.renewUploadLinks(mediaId, { signal }) };
  } catch (error) {
    // Finished before, though the answer never arrived.
    if (broke(error, 'not_uploading')) return undefined;
    // Left for so long that the API cleared it, or is about to.
    if (isUplinkApiError(error) && error.code === 'NOT_FOUND') return start(target, send);
    if (broke(error, 'upload_expired')) {
      // It would take a place on the house until then. If this fails, the API still clears it.
      await target.api.removeMedia(mediaId).catch(() => undefined);
      return start(target, send);
    }
    throw error;
  }
};

/** Sends the parts in turn, telling after each one, until one fails. */
const sendRound = async (
  api: StaffMediaApi,
  { partSize, parts }: Links,
  { file, signal, onProgress }: FileToSend,
  onSent: () => void,
) => {
  const partAt = (number: number) => file.slice((number - 1) * partSize, number * partSize);
  let done = file.size - parts.reduce((total, { number }) => total + partAt(number).size, 0);
  for (const { number, url } of parts) {
    signal.throwIfAborted();
    const part = partAt(number);
    const before = done;
    await api.sendUploadPart(url, part, {
      signal,
      onProgress: (bytes) => {
        onProgress(before + bytes);
      },
    });
    done += part.size;
    onProgress(done);
    onSent();
  }
};

const sendParts = async (api: StaffMediaApi, id: string, first: Links, send: FileToSend) => {
  let links = first;
  let idle = 0;
  while (links.parts.length > 0) {
    let sent = 0;
    try {
      await sendRound(api, links, send, () => {
        sent += 1;
      });
      return;
    } catch (error) {
      idle = sent > 0 ? 0 : idle + 1;
      if (!mayNeedNewLinks(error)) throw error;
      if (idle >= IDLE_ROUNDS) throw storageTrouble(error);
    }
    links = await api.renewUploadLinks(id, { signal: send.signal });
  }
};

/**
 * Sends one file: asks for its links only now, sends the parts (with new links when the old ones
 * ran out), and tells the API it is all there. It can be called again with the id it started.
 * Resolves with the file as the house has it; undefined when it had arrived before.
 */
export const sendFile = async (
  target: Target,
  send: FileToSend,
): Promise<StaffMedia | undefined> => {
  const { api } = target;
  const upload = await open(target, send);
  if (upload === undefined) return undefined;
  const { id, links } = upload;
  await sendParts(api, id, links, send);
  send.signal.throwIfAborted();
  try {
    return await api.completeUpload(id);
  } catch (error) {
    if (broke(error, 'not_uploading')) return undefined;
    if (!broke(error, 'upload_incomplete')) throw error;
    await sendParts(api, id, await api.renewUploadLinks(id, { signal: send.signal }), send);
    return api.completeUpload(id);
  }
};
