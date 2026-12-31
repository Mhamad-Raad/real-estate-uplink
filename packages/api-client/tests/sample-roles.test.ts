import type { StaffRole } from '@uplink/contracts';
import { SAMPLE_EPOCH } from '@uplink/contracts/samples';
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

  it('keeps a photographer to the tours and the count of their own houses', async () => {
    const api = createSampleApi({ now: () => SAMPLE_EPOCH });
    const theirs = api.actingAs('photographer').staff;
    const { items } = await api.staff.listListings({}, { limit: 50 });
    const house = items.find(({ tourId }) => tourId !== null);
    const [rebin] = (await api.staff.listTeam()).filter(({ role }) => role === 'photographer');
    if (house === undefined || rebin === undefined) throw new Error('No sample house or member');
    const counted = async () =>
      Object.values((await theirs.getOverview()).listings).reduce((sum, count) => sum + count, 0);
    const tour = await api.staff.getTour(house.id);
    if (tour === null) throw new Error('No sample tour');
    const status = { version: tour.version, status: 'draft' } as const;

    expect(await codeOf(theirs.getTour(house.id))).toBe('FORBIDDEN');
    expect(await codeOf(theirs.changeTourStatus(house.id, status))).toBe('FORBIDDEN');
    expect(await counted()).toBe(0);

    const request = { version: house.version, photographerId: rebin.id };
    await api.staff.assignPhotographer(house.id, request);
    expect(await codeOf(theirs.getTour(house.id))).toBe('resolved');
    expect(await codeOf(theirs.changeTourStatus(house.id, status))).toBe('resolved');
    expect(await counted()).toBe(1);

    const viewer = api.actingAs('viewer').staff;
    expect(await codeOf(viewer.getTour(house.id))).toBe('resolved');
    expect(await codeOf(viewer.changeTourStatus(house.id, status))).toBe('FORBIDDEN');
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
