import { describe, expect, it, vi } from 'vitest';
import {
  CITY_ID,
  governorate,
  GOVERNORATE_ID,
  NEIGHBOURHOOD_ID,
  newNeighbourhood,
  staffAs,
} from '../../../../tests/support/area-fixtures.ts';
import { inMemoryUseCases } from '../../../../tests/support/in-memory-use-cases.ts';
import {
  ForbiddenError,
  NotFoundError,
  VersionConflictError,
} from '../../../shared/kernel/errors.ts';
import { AreaRuleError } from '../domain/area-errors.ts';

const NOW = new Date('2026-12-22T10:00:00Z');
const owner = staffAs('owner');
const admin = staffAs('admin');

describe('listing areas', () => {
  it('shows staff every area, or one city and its neighbourhoods', async () => {
    const { useCases } = inMemoryUseCases();
    expect(await useCases.areas.listStaffAreas(staffAs('viewer'), {})).toHaveLength(3);
    const slemani = await useCases.areas.listStaffAreas(staffAs('agent'), { cityId: CITY_ID });
    expect(slemani.map(({ id }) => id).sort()).toEqual([CITY_ID, NEIGHBOURHOOD_ID].sort());
  });

  it('lets every staff role read areas, photographers too', async () => {
    const { useCases } = inMemoryUseCases();
    expect(await useCases.areas.listStaffAreas(staffAs('photographer'), {})).toHaveLength(3);
  });

  it('answers not found for an id that is not a city', async () => {
    const { useCases } = inMemoryUseCases();
    await expect(useCases.areas.listPublicAreas(GOVERNORATE_ID)).rejects.toThrow(NotFoundError);
    await expect(
      useCases.areas.listStaffAreas(owner, { cityId: NEIGHBOURHOOD_ID }),
    ).rejects.toThrow(NotFoundError);
  });

  it('shows customers only active areas', async () => {
    const { useCases } = inMemoryUseCases();
    await useCases.areas.setAreaArchived(owner, {
      id: NEIGHBOURHOOD_ID,
      version: 1,
      archived: true,
    });
    const shown = await useCases.areas.listPublicAreas(CITY_ID);
    expect(shown.map(({ id }) => id)).toEqual([CITY_ID]);
    expect(await useCases.areas.listStaffAreas(owner, { cityId: CITY_ID })).toHaveLength(2);
  });
});

describe('adding an area', () => {
  it('saves it with its search text and records who added it', async () => {
    const { useCases, areas, log } = inMemoryUseCases();
    const created = await useCases.areas.createArea(admin, newNeighbourhood());
    expect(created).toMatchObject({ version: 1, archivedAt: null, kind: 'neighborhood' });
    expect(areas.searchTexts.get(created.id)).toBe('بهختیاری بختیاری bakhtiyari');
    expect(log.entries).toEqual([
      expect.objectContaining({
        actorId: admin.actor.id,
        action: 'area.create',
        entity: 'area',
        entityId: created.id,
        before: null,
        ip: admin.ip,
        requestId: admin.requestId,
        at: NOW,
      }),
    ]);
    expect(log.entries[0]?.after).toMatchObject({ nameI18n: newNeighbourhood().name });
  });

  it.each(['agent', 'photographer', 'viewer'] as const)('is not for %s', async (role) => {
    const { useCases, log } = inMemoryUseCases();
    await expect(useCases.areas.createArea(staffAs(role), newNeighbourhood())).rejects.toThrow(
      ForbiddenError,
    );
    expect(log.entries).toEqual([]);
  });

  it('refuses a parent that does not exist', async () => {
    const { useCases } = inMemoryUseCases();
    const fields = { ...newNeighbourhood(), parentId: '00000000-0000-7000-8000-00000000dead' };
    await expect(useCases.areas.createArea(owner, fields)).rejects.toThrow(
      new AreaRuleError('parent_missing'),
    );
  });
});

describe('changing an area', () => {
  it('saves the next version and records before and after', async () => {
    const { useCases, log } = inMemoryUseCases();
    const fields = { ...newNeighbourhood(), name: { ckb: 'سەرچنار', en: 'Sarchinar' } };
    const saved = await useCases.areas.updateArea(owner, {
      id: NEIGHBOURHOOD_ID,
      version: 1,
      fields,
    });
    expect(saved.version).toBe(2);
    expect(log.entries[0]).toMatchObject({
      action: 'area.update',
      before: { nameI18n: { ckb: 'سەرچنار', en: 'Sarchnar' } },
      after: { nameI18n: { ckb: 'سەرچنار', en: 'Sarchinar' } },
    });
  });

  it('refuses an old version and an unknown area', async () => {
    const { useCases, log } = inMemoryUseCases();
    const update = { id: NEIGHBOURHOOD_ID, version: 1, fields: newNeighbourhood() };
    await useCases.areas.updateArea(owner, update);
    await expect(useCases.areas.updateArea(owner, update)).rejects.toThrow(VersionConflictError);
    const unknown = { ...update, id: '00000000-0000-7000-8000-00000000dead' };
    await expect(useCases.areas.updateArea(owner, unknown)).rejects.toThrow(NotFoundError);
    expect(log.entries).toHaveLength(1);
  });

  it('keeps the kind of an area that houses or submissions use', async () => {
    const { useCases, inUse } = inMemoryUseCases();
    const created = await useCases.areas.createArea(owner, {
      ...newNeighbourhood(),
      kind: 'city',
      parentId: GOVERNORATE_ID,
    });
    inUse.add(created.id);
    const fields = { ...newNeighbourhood(), kind: 'neighborhood' as const };
    await expect(
      useCases.areas.updateArea(owner, { id: created.id, version: 1, fields }),
    ).rejects.toThrow(new AreaRuleError('kind_locked'));
    inUse.clear();
    const saved = await useCases.areas.updateArea(owner, { id: created.id, version: 1, fields });
    expect(saved.kind).toBe('neighborhood');
  });

  it('refuses a parent of the wrong kind before locking it, then locks a right one', async () => {
    const { useCases, areas } = inMemoryUseCases();
    const reads = vi.spyOn(areas, 'findById');
    const intoOwnChild = { ...governorate(), parentId: CITY_ID };
    await expect(
      useCases.areas.updateArea(owner, { id: GOVERNORATE_ID, version: 1, fields: intoOwnChild }),
    ).rejects.toThrow(new AreaRuleError('parent_kind'));
    expect(reads.mock.calls).not.toContainEqual([CITY_ID, { lock: true }]);
    reads.mockClear();
    await useCases.areas.createArea(owner, newNeighbourhood());
    expect(reads.mock.calls).toEqual([
      [CITY_ID, { lock: false }],
      [CITY_ID, { lock: true }],
    ]);
  });

  it('keeps a used neighbourhood in its city, but moves an unused one', async () => {
    const { useCases, inUse } = inMemoryUseCases();
    const other = await useCases.areas.createArea(owner, {
      ...newNeighbourhood(),
      kind: 'city',
      parentId: GOVERNORATE_ID,
    });
    const moved = { ...newNeighbourhood(), parentId: other.id };
    inUse.add(NEIGHBOURHOOD_ID);
    await expect(
      useCases.areas.updateArea(owner, { id: NEIGHBOURHOOD_ID, version: 1, fields: moved }),
    ).rejects.toThrow(new AreaRuleError('parent_locked'));
    inUse.clear();
    const saved = await useCases.areas.updateArea(owner, {
      id: NEIGHBOURHOOD_ID,
      version: 1,
      fields: moved,
    });
    expect(saved.parentId).toBe(other.id);
  });

  it('keeps a city on offer ready', async () => {
    const { useCases } = inMemoryUseCases();
    const [city] = await useCases.areas.listStaffAreas(owner, { cityId: CITY_ID });
    if (city?.kind !== 'city') throw new Error('The fixture has a city.');
    const fields = { ...city, mapView: null };
    await expect(
      useCases.areas.updateArea(owner, { id: CITY_ID, version: 1, fields }),
    ).rejects.toThrow(new AreaRuleError('offered_city'));
  });

  it('is not for agents', async () => {
    const { useCases } = inMemoryUseCases();
    const update = { id: NEIGHBOURHOOD_ID, version: 1, fields: newNeighbourhood() };
    await expect(useCases.areas.updateArea(staffAs('agent'), update)).rejects.toThrow(
      ForbiddenError,
    );
  });
});

describe('archiving an area', () => {
  it('archives and brings back, recording each', async () => {
    const { useCases, log } = inMemoryUseCases();
    const input = { id: NEIGHBOURHOOD_ID, version: 1, archived: true };
    const archived = await useCases.areas.setAreaArchived(owner, input);
    expect(archived).toMatchObject({ archivedAt: NOW, version: 2 });
    const back = await useCases.areas.setAreaArchived(owner, {
      ...input,
      version: 2,
      archived: false,
    });
    expect(back).toMatchObject({ archivedAt: null, version: 3 });
    expect(log.entries.map(({ action }) => action)).toEqual(['area.archive', 'area.restore']);
  });

  it('changes nothing when the area is already in that state', async () => {
    const { useCases, log } = inMemoryUseCases();
    const input = { id: NEIGHBOURHOOD_ID, version: 1, archived: false };
    expect((await useCases.areas.setAreaArchived(owner, input)).version).toBe(1);
    expect(log.entries).toEqual([]);
  });

  it('refuses a city with active neighbourhoods, or on offer', async () => {
    const { useCases } = inMemoryUseCases();
    const city = { id: CITY_ID, version: 1, archived: true };
    await expect(useCases.areas.setAreaArchived(owner, city)).rejects.toThrow(
      new AreaRuleError('has_active_children'),
    );
    await useCases.areas.setAreaArchived(owner, {
      id: NEIGHBOURHOOD_ID,
      version: 1,
      archived: true,
    });
    await expect(useCases.areas.setAreaArchived(owner, city)).rejects.toThrow(
      new AreaRuleError('offered_city'),
    );
  });

  it('refuses an old version and roles other than owner and admin', async () => {
    const { useCases } = inMemoryUseCases();
    const input = { id: NEIGHBOURHOOD_ID, version: 2, archived: true };
    await expect(useCases.areas.setAreaArchived(owner, input)).rejects.toThrow(
      VersionConflictError,
    );
    await expect(
      useCases.areas.setAreaArchived(staffAs('viewer'), { ...input, version: 1 }),
    ).rejects.toThrow(ForbiddenError);
  });
});
