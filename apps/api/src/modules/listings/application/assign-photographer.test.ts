import { describe, expect, it } from 'vitest';
import {
  listingWorld,
  NOW,
  savedListing,
  staff,
} from '../../../../tests/support/listing-fixtures.ts';
import {
  ForbiddenError,
  NotFoundError,
  VersionConflictError,
} from '../../../shared/kernel/errors.ts';
import type { StaffRole } from '../../../shared/kernel/permissions/index.ts';
import type { HousePhotographer } from '../domain/listing-photographer.ts';
import { createAssignPhotographer, createListHousePhotographers } from './assign-photographer.ts';

const TEAM: readonly HousePhotographer[] = [
  { id: 'photographer-1', name: 'Awa', role: 'photographer', isActive: true },
  { id: 'photographer-2', name: 'Baran', role: 'photographer', isActive: true },
  { id: 'off', name: 'Chra', role: 'photographer', isActive: false },
  { id: 'moved', name: 'Dana', role: 'agent', isActive: true },
];

const setup = (photographerId: string | null = null) => {
  const world = listingWorld();
  const listing = world.store.seed(savedListing({ photographerId }));
  world.store.photographers.push(...TEAM);
  const deps = { ...world.deps, photographers: world.store.housePhotographers };
  const assign = createAssignPhotographer(deps);
  return {
    ...world,
    to: (id: string | null, role: StaffRole = 'agent', version = 3) =>
      assign(staff(role), { id: listing.id, version, photographerId: id }),
    choices: (role: StaffRole) =>
      createListHousePhotographers(deps)(staff(role), listing.id).then((found) =>
        found.map(({ id }) => id),
      ),
    stored: () => world.store.state.listings.get(listing.id),
  };
};

describe('assign a photographer', () => {
  it.each<StaffRole>(['owner', 'admin', 'agent'])(
    'is for %s, with an audit entry',
    async (role) => {
      const { store, to, stored } = setup();
      const saved = await to('photographer-1', role);
      expect(saved).toMatchObject({ photographerId: 'photographer-1', version: 4, updatedAt: NOW });
      expect(stored()?.photographerId).toBe('photographer-1');
      expect(store.state.audit).toEqual([
        expect.objectContaining({
          actorId: `${role}-1`,
          action: 'listing.assignPhotographer',
          entity: 'listing',
          before: { photographerId: null },
          after: { photographerId: 'photographer-1' },
        }),
      ]);
    },
  );

  it.each<StaffRole>(['photographer', 'viewer'])('is refused to %s', async (role) => {
    const { store, to } = setup('photographer-1');
    await expect(to('photographer-2', role)).rejects.toThrow(ForbiddenError);
    await expect(to(null, role)).rejects.toThrow(ForbiddenError);
    expect(store.steps).toEqual([]);
  });

  it.each(['off', 'moved', 'nobody'])('refuses %s, who cannot take houses', async (id) => {
    const { to, stored } = setup();
    await expect(to(id)).rejects.toMatchObject({ rule: 'photographer_unavailable' });
    expect(stored()?.version).toBe(3);
  });

  it('takes the photographer away, also one who can no longer take houses', async () => {
    const { to } = setup('off');
    expect(await to(null)).toMatchObject({ photographerId: null, version: 4 });
  });

  it('saves nothing for the same photographer again, also one switched off since', async () => {
    const { store, to } = setup('off');
    expect((await to('off')).version).toBe(3);
    expect(store.steps).toEqual([]);
  });

  it('refuses an old version and a house that is not there', async () => {
    const { deps, store, to } = setup();
    await expect(to('photographer-1', 'agent', 2)).rejects.toThrow(VersionConflictError);
    const assign = createAssignPhotographer({ ...deps, photographers: store.housePhotographers });
    await expect(
      assign(staff('agent'), { id: 'gone', version: 1, photographerId: null }),
    ).rejects.toThrow(NotFoundError);
  });
});

describe('the photographers of a house', () => {
  it('are the active ones for those who assign, and the one it has', async () => {
    expect(await setup().choices('agent')).toEqual(['photographer-1', 'photographer-2']);
    expect(await setup('photographer-2').choices('owner')).toEqual([
      'photographer-1',
      'photographer-2',
    ]);
    expect(await setup('off').choices('admin')).toEqual([
      'off',
      'photographer-1',
      'photographer-2',
    ]);
  });

  it('are only the one it has for everyone else who sees the house', async () => {
    expect(await setup().choices('viewer')).toEqual([]);
    expect(await setup('photographer-1').choices('viewer')).toEqual(['photographer-1']);
    expect(await setup('photographer-1').choices('photographer')).toEqual(['photographer-1']);
    await expect(setup('photographer-2').choices('photographer')).rejects.toThrow(ForbiddenError);
  });
});
