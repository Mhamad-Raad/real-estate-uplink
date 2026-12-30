import { UplinkApiError } from '@uplink/api-client';
import { createSampleApi } from '@uplink/api-client/sample';
import type { ApiErrorCode, ListingWrite, StaffListing } from '@uplink/contracts';
import { sampleListingId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { describe, expect, it, vi } from 'vitest';
import { writeOf } from '../editor/form/listing-write';
import { createNewHouseSender } from './send-new-house';

const setup = async () => {
  const { staff } = createSampleApi({ now: () => SAMPLE_EPOCH });
  const house = { ...writeOf(await staff.getListing(sampleListingId(1))), featured: null };
  const create = vi.fn(
    ({ listing, idempotencyKey }: { listing: ListingWrite; idempotencyKey: string }) =>
      staff.createListing(listing, { idempotencyKey }),
  );
  const save = vi.fn(({ id, ...request }: { id: string; version: number; listing: ListingWrite }) =>
    staff.saveListing(id, request),
  );
  const send = createNewHouseSender({ create, save });
  const keys = () => create.mock.calls.map(([{ idempotencyKey }]) => idempotencyKey);
  const count = async () => (await staff.listListings({}, { limit: 50 })).items.length;
  const before = await count();
  /** The API adds the house, but its answer never comes back. */
  const loseTheAnswer = () => {
    create.mockImplementationOnce(async ({ listing, idempotencyKey }) => {
      await staff.createListing(listing, { idempotencyKey });
      throw new UplinkApiError('NETWORK', 'No answer');
    });
  };
  const edited = (ours: number): ListingWrite => ({ ...house, price: { ...house.price, ours } });
  return {
    staff,
    house,
    create,
    save,
    send,
    keys,
    edited,
    loseTheAnswer,
    added: async () => (await count()) - before,
  };
};

const failure = (code: ApiErrorCode) => new UplinkApiError(code, code);
const houseIn = (result: Awaited<ReturnType<ReturnType<typeof createNewHouseSender>>>) => {
  if (result.kind !== 'added') throw new Error(`Not added: ${result.trouble}`);
  return result.house;
};

describe('sending a new house', () => {
  it.each<ApiErrorCode>(['VALIDATION_FAILED', 'LISTING_PRICE_INVALID', 'FORBIDDEN'])(
    'takes a new key for the same house after %s',
    async (code) => {
      const { house, create, send, keys } = await setup();
      create.mockRejectedValueOnce(failure(code));
      expect(await send(house)).toMatchObject({ kind: 'failed' });
      houseIn(await send(house));
      const [first, second] = keys();
      expect(second).not.toBe(first);
    },
  );

  it.each<ApiErrorCode>([
    'NETWORK',
    'INTERNAL',
    'SERVER_BUSY',
    'RATE_LIMITED',
    'IDEMPOTENCY_IN_PROGRESS',
    'UNAUTHENTICATED',
  ])('keeps the key of the same house after %s', async (code) => {
    const { house, create, send, keys } = await setup();
    create.mockRejectedValueOnce(failure(code));
    expect(await send(house)).toMatchObject({ kind: 'failed' });
    houseIn(await send(house));
    const [first, second] = keys();
    expect(second).toBe(first);
  });

  it('says the result is unknown only when the house may have been added', async () => {
    const { house, create, send, edited } = await setup();
    create.mockRejectedValueOnce(failure('RATE_LIMITED'));
    expect(await send(house)).toMatchObject({ trouble: 'failed' });
    create.mockRejectedValueOnce(failure('NETWORK'));
    expect(await send(house)).toMatchObject({ trouble: 'unknown' });
    // A pause says nothing about the house sent before it.
    create.mockRejectedValueOnce(failure('RATE_LIMITED'));
    expect(await send(edited(house.price.ours - 100))).toMatchObject({ trouble: 'unknown' });
  });

  it('saves an edit onto the house whose answer was lost', async () => {
    const { house, send, edited, loseTheAnswer, added, keys, save } = await setup();
    loseTheAnswer();
    await send(house);
    const saved = houseIn(await send(edited(house.price.ours - 100)));
    expect(saved).toMatchObject({ version: 2, price: { ours: house.price.ours - 100 } });
    expect(new Set(keys()).size).toBe(1);
    expect(save).toHaveBeenCalledOnce();
    expect(await added()).toBe(1);
  });

  it('adds the edited house when the first one never arrived or was refused', async () => {
    const { house, create, send, edited, added, keys, save } = await setup();
    create.mockRejectedValueOnce(failure('NETWORK'));
    await send(house);
    create.mockRejectedValueOnce(failure('VALIDATION_FAILED'));
    const saved = houseIn(await send(edited(house.price.ours - 100)));
    expect(saved).toMatchObject({ version: 1, price: { ours: house.price.ours - 100 } });
    expect(new Set(keys()).size).toBe(2);
    expect(save).not.toHaveBeenCalled();
    expect(await added()).toBe(1);
  });

  it('goes on from a lost edit, also back to what was sent first', async () => {
    const { staff, house, send, edited, loseTheAnswer, added, save } = await setup();
    loseTheAnswer();
    await send(house);
    save.mockImplementationOnce(async ({ id, ...request }) => {
      await staff.saveListing(id, request);
      throw new UplinkApiError('NETWORK', 'No answer');
    });
    expect(await send(edited(house.price.ours - 100))).toMatchObject({ trouble: 'unsaved' });
    expect(houseIn(await send(house)).price.ours).toBe(house.price.ours);
    expect(await added()).toBe(1);
  });

  it('does not save over a house someone else changed since', async () => {
    const { staff, house, create, send, edited, loseTheAnswer, save } = await setup();
    loseTheAnswer();
    await send(house);
    create.mockImplementationOnce(async ({ listing, idempotencyKey }) => {
      const now: StaffListing = await staff.createListing(listing, { idempotencyKey });
      return { ...now, version: 2, updatedBy: 'someone-else' };
    });
    expect(await send(edited(house.price.ours - 100))).toMatchObject({ trouble: 'changed' });
    expect(save).not.toHaveBeenCalled();
    save.mockRejectedValueOnce(failure('VERSION_CONFLICT'));
    expect(await send(edited(house.price.ours - 100))).toMatchObject({ trouble: 'changed' });
  });
});
