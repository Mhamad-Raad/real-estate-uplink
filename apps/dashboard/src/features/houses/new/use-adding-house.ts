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
import { useStaffRole } from '@/lib/staff-role';
import { saveTroubleOf } from '../editor/form/refusal';

/**
 * Why no new house opened. `unknown`: the answer was lost, so it may have been added. `checkFirst`:
 * the same, but sending it again could add it twice.
 */
export type AddTrouble = 'refused' | 'forbidden' | 'failed' | 'unknown' | 'checkFirst';

type Sent = {
  readonly listing: ListingWrite;
  readonly idempotencyKey: string;
  /** Keys belong to the member who sent them; undefined on sample data, which has no sign-in. */
  readonly memberId: string | undefined;
  readonly firstSentAt: number;
};

/** Gives the form's house, or undefined when it needs a fix first. */
type ReadHouse = () => Promise<ListingWrite | undefined>;

/** The API remembers a key for a day; an hour is left for clocks and slow answers. */
const KEY_LASTS_MS = 23 * 60 * 60 * 1000;

const isRefusal = (error: unknown) => saveTroubleOf(error) === 'refused';

/** Whether the house may have been added although this came back. A pause stops it before that. */
const mayBeAdded = (error: unknown) =>
  isRetryable(error) && !(isUplinkApiError(error) && error.code === 'RATE_LIMITED');

const troubleOf = (error: unknown): AddTrouble => {
  const trouble = saveTroubleOf(error);
  return trouble === 'refused' || trouble === 'forbidden' ? trouble : 'failed';
};

/** Whether the API still knows the key of what was sent, for whoever is signed in now. */
const isKeyKnown = async (auth: StaffAuthApi, { memberId, firstSentAt }: Sent) => {
  if (Date.now() - firstSentAt > KEY_LASTS_MS) return false;
  if (memberId === undefined) return true;
  // Another tab may have signed in as someone else. Signed out, the API refuses by itself.
  const session = await auth.getSession();
  return session === null || session.staff.id === memberId;
};

/**
 * Adds a house once. While it is unknown whether the API added it, only the very same house goes
 * again, with the same key; it is over once the house comes back or the API refuses it.
 */
export const useAddingHouse = (onAdded: (house: StaffListing) => void) => {
  const { mutateAsync: create } = useCreateListing();
  const auth = useStaffAuth();
  const { staff } = useStaffRole();
  const [progress, setProgress] = useState<'editing' | 'saving' | 'added'>('editing');
  const [failure, setFailure] = useState<{ trouble: AddTrouble; error?: unknown }>();
  // Refs, as a press can come before the page is drawn again.
  const unknown = useRef<Sent>(undefined);
  const isBusy = useRef(false);

  /** The new house, or undefined with the trouble shown. */
  const send = async (sent: Sent) => {
    setProgress('saving');
    try {
      if (sent !== unknown.current || (await isKeyKnown(auth, sent))) {
        return await create({ listing: sent.listing, idempotencyKey: sent.idempotencyKey });
      }
      setFailure({ trouble: 'checkFirst' });
    } catch (error) {
      if (isRefusal(error)) unknown.current = undefined;
      else if (mayBeAdded(error)) unknown.current = sent;
      setFailure(unknown.current ? { trouble: 'unknown' } : { trouble: troubleOf(error), error });
    }
    setProgress('editing');
    return undefined;
  };

  /** What was sent before when its result is unknown, else the form's house once it is right. */
  const next = async (read: ReadHouse): Promise<Sent | undefined> => {
    if (unknown.current !== undefined) return unknown.current;
    setFailure(undefined);
    const listing = await read();
    if (listing === undefined) return undefined;
    const idempotencyKey = createIdempotencyKey();
    return { listing, idempotencyKey, memberId: staff?.id, firstSentAt: Date.now() };
  };

  const submit = async (read: ReadHouse) => {
    if (isBusy.current) return;
    isBusy.current = true;
    const sent = await next(read);
    const house = sent && (await send(sent));
    // Once added, the page is on its way to the editor and sends nothing more.
    isBusy.current = house !== undefined;
    if (house === undefined) return;
    setProgress('added');
    onAdded(house);
  };

  return { submit, progress, trouble: failure?.trouble ?? null, error: failure?.error };
};
