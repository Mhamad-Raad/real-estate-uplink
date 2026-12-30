import { createIdempotencyKey, isUplinkApiError } from '@uplink/api-client';
import type { ApiErrorCode, ListingWrite, StaffListing } from '@uplink/contracts';
import { refusalReasonsOf, saveTroubleOf } from '../editor/form/refusal';

/**
 * Why there is no new house to open. `unknown`: the answer was lost, so it may be there. `unsaved`
 * and `changed`: it is there, without the last edits, because their save failed or because someone
 * else changed the house first.
 */
export type NewHouseTrouble =
  'refused' | 'forbidden' | 'failed' | 'unknown' | 'unsaved' | 'changed';

export type NewHouseResult =
  | { readonly kind: 'added'; readonly house: StaffListing }
  | { readonly kind: 'failed'; readonly trouble: NewHouseTrouble; readonly error?: unknown };

type Calls = {
  readonly create: (request: {
    readonly listing: ListingWrite;
    readonly idempotencyKey: string;
  }) => Promise<StaffListing>;
  readonly save: (request: {
    readonly id: string;
    readonly version: number;
    readonly listing: ListingWrite;
  }) => Promise<StaffListing>;
};

type Sent = {
  readonly listing: ListingWrite;
  readonly body: string;
  readonly key: string;
  /** An answer was lost, or the house is known to be there: another key would add it twice. */
  mayBeAdded: boolean;
  /** An edit was sent onto the added house, so what is stored may differ from `listing`. */
  isEdited: boolean;
};

type Attempt =
  | { readonly kind: 'there'; readonly house: StaffListing }
  | { readonly kind: 'refused'; readonly error: unknown }
  | { readonly kind: 'open'; readonly error: unknown };

/** The API's own answers to a new house. It keeps them for the key, so the key is used up. */
const REFUSALS: ReadonlySet<ApiErrorCode> = new Set<ApiErrorCode>([
  'VALIDATION_FAILED',
  'LISTING_PRICE_INVALID',
  'FORBIDDEN',
  'IDEMPOTENCY_KEY_REUSED',
]);
/** After these nobody knows whether the house was added. */
const LOST: ReadonlySet<ApiErrorCode> = new Set<ApiErrorCode>([
  'NETWORK',
  'INTERNAL',
  'SERVER_BUSY',
  'IDEMPOTENCY_IN_PROGRESS',
]);

const failed = (trouble: NewHouseTrouble, error?: unknown): NewHouseResult => ({
  kind: 'failed',
  trouble,
  error,
});

const refusalTrouble = (error: unknown): NewHouseTrouble => {
  const trouble = saveTroubleOf(error);
  return trouble === 'refused' || trouble === 'forbidden' ? trouble : 'failed';
};

const attempt = async ({ create }: Calls, sent: Sent): Promise<Attempt> => {
  try {
    const house = await create({ listing: sent.listing, idempotencyKey: sent.key });
    sent.mayBeAdded = true;
    return { kind: 'there', house };
  } catch (error) {
    if (isUplinkApiError(error) && REFUSALS.has(error.code)) return { kind: 'refused', error };
    if (!isUplinkApiError(error) || LOST.has(error.code)) sent.mayBeAdded = true;
    return { kind: 'open', error };
  }
};

/** Puts the form as it is now onto the house that is already there. */
const saveOnto = async (
  { save }: Calls,
  house: StaffListing,
  listing: ListingWrite,
): Promise<NewHouseResult> => {
  if (house.updatedBy !== house.createdBy) return failed('changed');
  try {
    const { id, version } = house;
    return { kind: 'added', house: await save({ id, version, listing }) };
  } catch (error) {
    if (saveTroubleOf(error) === 'conflict') return failed('changed', error);
    return failed(refusalReasonsOf(error).length > 0 ? 'refused' : 'unsaved', error);
  }
};

/**
 * Sends the form's house so that it is added once, whatever gets lost on the way. The same house
 * sent again keeps its key. When the result is unknown and the form was edited since, the first
 * house goes again with its old key, and the edits are saved onto the house that comes back.
 */
export const createNewHouseSender = (calls: Calls) => {
  let last: Sent | undefined;
  const send = async (listing: ListingWrite): Promise<NewHouseResult> => {
    const body = JSON.stringify(listing);
    if (last === undefined || (last.body !== body && !last.mayBeAdded)) {
      last = { listing, body, key: createIdempotencyKey(), mayBeAdded: false, isEdited: false };
    }
    const sent = last;
    const isSame = sent.body === body;
    const result = await attempt(calls, sent);
    if (result.kind === 'refused') {
      last = undefined;
      // The first house was never added, so the edited one is a new house of its own.
      return isSame ? failed(refusalTrouble(result.error), result.error) : send(listing);
    }
    if (result.kind === 'open') return failed(sent.mayBeAdded ? 'unknown' : 'failed', result.error);
    if (isSame && !sent.isEdited) return { kind: 'added', house: result.house };
    sent.isEdited = true;
    return saveOnto(calls, result.house, listing);
  };
  return send;
};
