import { createSampleApi } from '@uplink/api-client/sample';
import { MAX_AREA_ALIASES } from '@uplink/contracts';
import { sampleAreaId } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { aliasesOf, areaProblems, areaTree, newArea, parentChoices } from './area-tree';

const sampleAreas = () => createSampleApi().staff.listAreas({});

describe('areaTree', () => {
  it('puts cities in governorates and neighbourhoods in cities, sorted by name', async () => {
    const tree = areaTree(await sampleAreas(), 'en');
    const kinds = tree.map(({ area }) => area.kind);
    expect(new Set(kinds)).toEqual(new Set(['governorate']));
    for (const governorate of tree) {
      for (const city of governorate.children) {
        expect(city.area.kind).toBe('city');
        const names = city.children.map(({ name }) => name);
        expect(names).toEqual(names.toSorted((a, b) => a.localeCompare(b, 'en')));
        expect(city.children.every(({ area }) => area.kind === 'neighborhood')).toBe(true);
      }
    }
  });

  it('finds an area by another spelling or a letter variant, with its parents', async () => {
    const areas = await sampleAreas();
    const byAlias = areaTree(areas, 'en', 'sarchinar');
    const city = byAlias[0]?.children[0];
    expect(city?.children.map(({ name }) => name)).toEqual(['Sarchnar']);
    expect(areaTree(areas, 'ckb', 'سەرچنار')[0]?.children[0]?.children).toHaveLength(1);
    expect(areaTree(areas, 'en', 'nowhere at all')).toEqual([]);
  });
});

describe('parentChoices', () => {
  it('offers governorates to a city and cities to a neighbourhood', async () => {
    const areas = await sampleAreas();
    expect(parentChoices(areas, 'city').every(({ kind }) => kind === 'governorate')).toBe(true);
    expect(parentChoices(areas, 'neighborhood').every(({ kind }) => kind === 'city')).toBe(true);
    expect(parentChoices(areas, 'governorate')).toEqual([]);
  });

  it('leaves out archived areas, but keeps the parent the area has now', async () => {
    const api = createSampleApi();
    const erbil = (await api.staff.listAreas({})).find(({ id }) => id === sampleAreaId('erbil'));
    if (!erbil) throw new Error('The samples have Erbil.');
    const { parentId, kind, aliases, centroid, mapView } = erbil;
    const town = await api.staff.saveArea(null, {
      area: { parentId, kind, name: { ckb: 'شارۆچکە' }, aliases, centroid, mapView },
    });
    await api.staff.setAreaArchived(town.id, { version: 1, archived: true });
    const areas = await api.staff.listAreas({});
    const ids = (keepId: string | null) =>
      parentChoices(areas, 'neighborhood', keepId).map(({ id }) => id);
    expect(ids(null)).toContain(erbil.id);
    expect(ids(null)).not.toContain(town.id);
    expect(ids(town.id)).toContain(town.id);
  });
});

describe('aliasesOf', () => {
  it('reads one per line without blanks or repeats', () => {
    expect(aliasesOf(' Salim St \n\nSalim St\nشەقامی سالم\n')).toEqual(['Salim St', 'شەقامی سالم']);
    expect(aliasesOf('')).toEqual([]);
  });
});

describe('areaProblems', () => {
  it('asks for a Kurdish name and a parent', () => {
    expect(areaProblems(newArea('city', null))).toEqual(['missingName', 'noParent']);
    expect(areaProblems({ ...newArea('governorate', 'x'), name: { ckb: 'ناو' } })).toEqual([
      'noParent',
    ]);
  });

  it('keeps other spellings within the limits', () => {
    const area = { ...newArea('governorate', null), name: { ckb: 'ناو' } };
    expect(areaProblems(area)).toEqual([]);
    const many = Array.from({ length: MAX_AREA_ALIASES + 1 }, (_, index) => `a${String(index)}`);
    expect(areaProblems({ ...area, aliases: many })).toEqual(['tooManyAliases']);
    expect(areaProblems({ ...area, aliases: ['x'.repeat(81)] })).toEqual(['aliasTooLong']);
  });
});
