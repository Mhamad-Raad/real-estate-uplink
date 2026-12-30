import {
  createIdempotencyKey,
  isRetryable,
  isUplinkApiError,
  type StaffAuthApi,
  useCreateListing,
} from '@uplink/api-client';
import type { ListingWrite, StaffListing } from '@uplink/contracts';
import { useRef, useState } from 'react';
import { useStaffAuth } from '@/lib/staff-auth';
import { type SaveTrouble, saveTroubleOf } from '../editor/form/refusal';

type Sent = {
  readonly listing: ListingWrite;
  readonly idempotencyKey: string;
  /** Keys belong to the member who sent them; null when nobody was signed in. */
  readonly memberId: string | null;
  readonly firstSentAt: number;
};

/** What was sent and may have been added, as its answer was lost. */
type Lost = {
  readonly sent: Sent;
  readonly failedTries: number;
  /** Trying again may not settle it, so the user is asked to look for the house. */
  readonly isCheckDue: boolean;
};

/** Why no new house opened. While there is `lost`, only the very same house may go again. */
export type Stop =
  | { readonly lost: Lost; readonly mayTryAgain: boolean }
  | {
      readonly lost?: never;
      readonly trouble: Exclude<SaveTrouble, 'conflict' | null>;
      readonly error: unknown;
    };

type Outcome = { readonly house: StaffListing } | { readonly stop: Stop };

type Create = (sent: Pick<Sent, 'listing' | 'idempotencyKey'>) => Promise<StaffListing>;

/** Gives the form's house, or undefined when it needs a fix first. */
type ReadHouse = () => Promise<ListingWrite | undefined>;

/** The API remembers a key for a day; an hour is left for clocks and slow answers. */
const KEY_LASTS_MS = 23 * 60 * 60 * 1000;

const TRIES_BEFORE_CHECK = 3;

/** Whether the house may have been added although this came back. A pause stops it before that. */
const mayBeAdded = (error: unknown) =>
  isRetryable(error) && !(isUplinkApiError(error) && error.code === 'RATE_LIMITED');

const notAdded = (error: unknown): Outcome => {
  const trouble = saveTroubleOf(error);
  const isNamed = trouble === 'refused' || trouble === 'forbidden';
  return { stop: { trouble: isNamed ? trouble : 'failed', error } };
};

/** Who the browser is signed in as now: another tab may have changed that since the page opened. */
const memberNow = async (auth: StaffAuthApi) => (await auth.getSession())?.staff.id ?? null;

/** Whether the API still knows the key of what was sent, for whoever is signed in now. */
const isKeyKnown = async (auth: StaffAuthApi, { memberId, firstSentAt }: Sent) => {
  if (Date.now() - firstSentAt > KEY_LASTS_MS) return false;
  const now = await memberNow(auth);
  // Signed out, the API refuses by itself.
  return now === null || now === memberId;
};

const sendFirst = async (
  create: Create,
  auth: StaffAuthApi,
  listing: ListingWrite,
): Promise<Outcome> => {
  let memberId: string | null;
  try {
    memberId = await memberNow(auth);
  } catch (error) {
    return notAdded(error);
  }
  const idempotencyKey = createIdempotencyKey();
  const sent = { listing, idempotencyKey, memberId, firstSentAt: Date.now() };
  try {
    return { house: await create({ listing, idempotencyKey }) };
  } catch (error) {
    if (!mayBeAdded(error)) return notAdded(error);
    return { stop: { lost: { sent, failedTries: 0, isCheckDue: false }, mayTryAgain: true } };
  }
};

const sendAgain = async (create: Create, auth: StaffAuthApi, lost: Lost): Promise<Outcome> => {
  const { listing, idempotencyKey } = lost.sent;
  try {
    if (!(await isKeyKnown(auth, lost.sent))) {
      return { stop: { lost: { ...lost, isCheckDue: true }, mayTryAgain: false } };
    }
    return { house: await create({ listing, idempotencyKey }) };
  } catch (error) {
    const trouble = saveTroubleOf(error);
    if (trouble === 'refused') return notAdded(error);
    const failedTries = lost.failedTries + 1;
    const isCheckDue =
      lost.isCheckDue || trouble === 'forbidden' || failedTries >= TRIES_BEFORE_CHECK;
    return { stop: { lost: { ...lost, failedTries, isCheckDue }, mayTryAgain: true } };
  }
};

/**
 * Adds a house once. While it is unknown whether the API added it, only the very same house goes
 * again, with the same key. That ends when the house comes back, the API refuses it, or the user
 * says that it is not there.
 */
export const useAddingHouse = (onAdded: (house: StaffListing) => void) => {
  const { mutateAsync: create } = useCreateListing();
  const auth = useStaffAuth();
  const [progress, setProgress] = useState<'editing' | 'saving' | 'added'>('editing');
  const [stop, setStop] = useState<Stop>();
  // Refs, as a press can come before the page is drawn again.
  const isBusy = useRef(false);
  const lost = useRef<Lost>(undefined);

  const stopWith = (next: Stop | undefined) => {
    lost.current = next?.lost;
    setStop(next);
  };

  const send = async (read: ReadHouse): Promise<Outcome | undefined> => {
    if (lost.current) {
      setProgress('saving');
      return sendAgain(create, auth, lost.current);
    }
    stopWith(undefined);
    const listing = await read();
    if (listing === undefined) return undefined;
    setProgress('saving');
    return sendFirst(create, auth, listing);
  };

  const submit = async (read: ReadHouse) => {
    if (isBusy.current) return;
    isBusy.current = true;
    const outcome = await send(read);
    if (outcome && 'house' in outcome) {
      // Still busy: the page is on its way to the editor and sends nothing more.
      setProgress('added');
      onAdded(outcome.house);
      return;
    }
    stopWith(outcome?.stop);
    setProgress('editing');
    isBusy.current = false;
  };

  /** The user looked and the house is not there: it can be changed and goes as a new one. */
  const startOver = () => {
    if (!isBusy.current) stopWith(undefined);
  };

  return { submit, startOver, progress, stop };
};
