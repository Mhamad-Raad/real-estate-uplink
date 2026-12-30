import type { StaffRole } from '@uplink/contracts';
import { SAMPLE_EPOCH, sampleListingId } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { isUplinkApiError } from '../src/index.ts';
import { createSampleApi } from '../src/sample/index.ts';

const staffAs = (actAs: StaffRole) => createSampleApi({ now: () => SAMPLE_EPOCH, actAs }).staff;

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return 'resolved';
  } catch (error) {
    if (!isUplinkApiError(error)) throw error;
    return error.code;
  }
};

describe('the sample API acting as a role', () => {
  it.each<StaffRole>(['owner', 'admin', 'agent'])(
    'shows %s the owner of every house',
    async (role) => {
      const staff = staffAs(role);
      const page = await staff.listListings({}, { limit: 50 });
      expect(page.items.every(({ owner }) => owner !== undefined)).toBe(true);
      const [first] = page.items;
      expect((await staff.getListing(first?.id ?? '')).owner).toBeDefined();
    },
  );

  it('shows a photographer no files of a house that is not theirs', async () => {
    expect(await codeOf(staffAs('photographer').listListingMedia(sampleListingId(1)))).toBe(
      'FORBIDDEN',
    );
  });

  it('shows a viewer no owner or notes, and refuses their house writes', async () => {
    const staff = staffAs('viewer');
    const page = await staff.listListings({}, { limit: 50 });
    expect(page.items.length).toBeGreaterThan(0);
    expect(JSON.stringify(page)).not.toMatch(/"owner"|"internalNotes"/);
    const [house] = page.items;
    if (house === undefined) throw new Error('No sample house');
    expect((await staff.getListing(house.id)).owner).toBeUndefined();
    const request = { version: house.version, status: 'archived' } as const;
    expect(await codeOf(staff.changeListingStatus(house.id, request))).toBe('FORBIDDEN');
  });
});
