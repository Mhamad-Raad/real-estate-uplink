import type { StaffMedia, TourImport } from '@uplink/contracts';
import { isRetryable } from '../errors.ts';

const SOON_MS = 3000;
const SELDOM_MS = 15_000;
/** A file still being checked after this long is stuck, or behind many others. */
const SOON_FOR_MS = 60_000;

type LastRead = {
  readonly data: readonly Pick<StaffMedia, 'id' | 'status'>[] | undefined;
  readonly error: Error | null;
};

/** The rooms of an import as files on their way: while it runs, someone may be sending any of them. */
export const roomsOnTheirWay = (tourImport: TourImport | null | undefined): LastRead['data'] => {
  if (tourImport?.status !== 'running') return [];
  return tourImport.rooms.map(({ id, status }) => ({
    id,
    status: status === 'processing' ? status : 'uploading',
  }));
};

/**
 * How long until the files of a house are read again: soon while one is being checked, seldom while
 * one is sent, checked for long, or after trouble that can pass. Never when nothing is on its way,
 * or when asking again cannot help (a session that ended). One of these for each place that reads.
 */
export const createPauses = () => {
  let checking = '';
  let since = 0;
  return ({ data = [], error }: LastRead, now: number): number | false => {
    if (error !== null) return isRetryable(error) && SELDOM_MS;
    const processing = data.filter(({ status }) => status === 'processing').map(({ id }) => id);
    if (processing.join() !== checking) {
      checking = processing.join();
      since = now;
    }
    if (processing.length > 0) return now - since < SOON_FOR_MS ? SOON_MS : SELDOM_MS;
    return data.some(({ status }) => status === 'uploading') && SELDOM_MS;
  };
};
