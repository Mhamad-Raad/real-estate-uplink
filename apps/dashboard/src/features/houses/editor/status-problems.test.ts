import { UplinkApiError } from '@uplink/api-client';
import { describe, expect, it } from 'vitest';
import { missingFrom } from './status-problems';

const refusal = (missing: string | string[]) =>
  new UplinkApiError('LISTING_STATUS_INVALID', 'Not ready', { details: { missing } });

describe('missingFrom', () => {
  it('keeps every publish problem the API names', () => {
    const all = ['title', 'price', 'photos', 'owner_agreement', 'area_archived'];
    expect(missingFrom(refusal(all))).toEqual(all);
  });

  it('drops codes it does not know and other errors', () => {
    expect(missingFrom(refusal(['photos', 'unknown']))).toEqual(['photos']);
    expect(missingFrom(refusal('photos'))).toEqual([]);
    expect(missingFrom(new UplinkApiError('VERSION_CONFLICT', 'Changed'))).toEqual([]);
    expect(missingFrom(new Error('offline'))).toEqual([]);
  });
});
