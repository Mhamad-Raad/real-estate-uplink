import { describe, expect, it } from 'vitest';
import {
  city,
  governorate,
  MAP_VIEW,
  neighbourhood,
  newNeighbourhood,
} from '../../../../tests/support/area-fixtures.ts';
import { VersionConflictError } from '../../../shared/kernel/errors.ts';
import { AreaRuleError } from './area-errors.ts';
import {
  archiveChange,
  ensurePlacement,
  ensureUpdateAllowed,
  ensureVersion,
  isReadyToOffer,
} from './area-rules.ts';

const NOW = new Date('2026-12-22T10:00:00Z');
const ruleOf = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    if (error instanceof AreaRuleError) return error.rule;
    throw error;
  }
  return 'none';
};

describe('ensureVersion', () => {
  it('passes the version that was read and refuses any other', () => {
    expect(() => {
      ensureVersion(city(), 1);
    }).not.toThrow();
    expect(() => {
      ensureVersion(city(), 2);
    }).toThrow(VersionConflictError);
  });
});

describe('ensurePlacement', () => {
  it('puts each kind inside the kind above it', () => {
    expect(
      ruleOf(() => {
        ensurePlacement(governorate(), null);
      }),
    ).toBe('none');
    expect(
      ruleOf(() => {
        ensurePlacement(city(), governorate());
      }),
    ).toBe('none');
    expect(
      ruleOf(() => {
        ensurePlacement(newNeighbourhood(), city());
      }),
    ).toBe('none');
  });

  it.each([
    ['a neighbourhood straight in a governorate', newNeighbourhood(), governorate()],
    ['a city with no governorate', city(), null],
    ['a governorate inside a city', governorate(), city()],
    ['a city inside itself', city(), city()],
    ['a neighbourhood inside a neighbourhood', newNeighbourhood(), neighbourhood()],
  ] as const)('refuses %s', (_, fields, parent) => {
    expect(
      ruleOf(() => {
        ensurePlacement(fields, parent);
      }),
    ).toBe('parent_kind');
  });

  it('refuses a parent that does not exist or is archived', () => {
    expect(
      ruleOf(() => {
        ensurePlacement(newNeighbourhood(), undefined);
      }),
    ).toBe('parent_missing');
    const archived = { ...city(), archivedAt: NOW };
    expect(
      ruleOf(() => {
        ensurePlacement(newNeighbourhood(), archived);
      }),
    ).toBe('parent_archived');
  });

  it('lets an archived area stay in its archived parent', () => {
    const archived = { ...city(), archivedAt: NOW };
    expect(
      ruleOf(() => {
        ensurePlacement(newNeighbourhood(), archived, true);
      }),
    ).toBe('none');
  });

  it('keeps a city centre inside its map view', () => {
    const away = { ...city(), centroid: { lat: 36.19, lng: 44.01 } };
    expect(
      ruleOf(() => {
        ensurePlacement(away, governorate());
      }),
    ).toBe('center_outside_map');
    const edge = { ...city(), centroid: { lat: MAP_VIEW.bounds.north, lng: MAP_VIEW.bounds.west } };
    expect(
      ruleOf(() => {
        ensurePlacement(edge, governorate());
      }),
    ).toBe('none');
  });

  it('gives a map view to cities only', () => {
    const mapped = { ...newNeighbourhood(), mapView: MAP_VIEW };
    expect(
      ruleOf(() => {
        ensurePlacement(mapped, city());
      }),
    ).toBe('map_view_city_only');
  });
});

describe('ensureUpdateAllowed', () => {
  const facts = {
    current: city(),
    next: city(),
    hasChildren: false,
    isInUse: false,
    isOffered: false,
  };

  it('lets an area change', () => {
    expect(
      ruleOf(() => {
        ensureUpdateAllowed(facts);
      }),
    ).toBe('none');
  });

  it('keeps the kind of an area with areas inside', () => {
    const next = { ...city(), kind: 'neighborhood' as const };
    expect(
      ruleOf(() => {
        ensureUpdateAllowed({ ...facts, next, hasChildren: true });
      }),
    ).toBe('kind_locked');
    expect(
      ruleOf(() => {
        ensureUpdateAllowed({ ...facts, next });
      }),
    ).toBe('none');
  });

  it('keeps the kind of an area that houses or submissions use', () => {
    const next = { ...city(), kind: 'neighborhood' as const };
    expect(
      ruleOf(() => {
        ensureUpdateAllowed({ ...facts, next, isInUse: true });
      }),
    ).toBe('kind_locked');
    expect(
      ruleOf(() => {
        ensureUpdateAllowed({ ...facts, isInUse: true });
      }),
    ).toBe('none');
  });

  it('keeps the parent of an area with areas inside or in use', () => {
    const OTHER_GOVERNORATE = '00000000-0000-7000-8000-0000000000b1';
    const next = { ...city(), parentId: OTHER_GOVERNORATE };
    for (const used of [{ hasChildren: true }, { isInUse: true }]) {
      expect(
        ruleOf(() => {
          ensureUpdateAllowed({ ...facts, ...used, next });
        }),
      ).toBe('parent_locked');
    }
    expect(
      ruleOf(() => {
        ensureUpdateAllowed({ ...facts, next });
      }),
    ).toBe('none');
  });

  it('keeps a city on offer ready: a city, with its centre and map view', () => {
    const offered = { ...facts, isOffered: true };
    for (const next of [
      { ...city(), mapView: null },
      { ...city(), centroid: null },
      { ...city(), kind: 'neighborhood' as const },
    ]) {
      expect(
        ruleOf(() => {
          ensureUpdateAllowed({ ...offered, next });
        }),
      ).toBe('offered_city');
    }
  });
});

describe('isReadyToOffer', () => {
  it('needs an active city with a centre and a map view', () => {
    expect(isReadyToOffer(city())).toBe(true);
    expect(isReadyToOffer({ ...city(), archivedAt: NOW })).toBe(false);
    expect(isReadyToOffer({ ...city(), mapView: null })).toBe(false);
    expect(isReadyToOffer(neighbourhood())).toBe(false);
  });
});

describe('archiveChange', () => {
  const facts = {
    area: neighbourhood(),
    archived: true,
    hasActiveChildren: false,
    isOffered: false,
    parent: city(),
  };

  it('archives now, or keeps the first archive time', () => {
    expect(archiveChange(facts, NOW)).toEqual(NOW);
    const earlier = new Date('2026-12-01T00:00:00Z');
    expect(
      archiveChange({ ...facts, area: { ...neighbourhood(), archivedAt: earlier } }, NOW),
    ).toBe(earlier);
  });

  it('refuses while active areas are inside or the app offers it', () => {
    expect(ruleOf(() => archiveChange({ ...facts, hasActiveChildren: true }, NOW))).toBe(
      'has_active_children',
    );
    expect(ruleOf(() => archiveChange({ ...facts, area: city(), isOffered: true }, NOW))).toBe(
      'offered_city',
    );
  });

  it('brings an area back only inside an active parent', () => {
    const back = { ...facts, archived: false };
    expect(archiveChange(back, NOW)).toBeNull();
    expect(archiveChange({ ...back, area: governorate(), parent: null }, NOW)).toBeNull();
    const archivedParent = { ...city(), archivedAt: NOW };
    expect(ruleOf(() => archiveChange({ ...back, parent: archivedParent }, NOW))).toBe(
      'parent_archived',
    );
    expect(ruleOf(() => archiveChange({ ...back, parent: undefined }, NOW))).toBe('parent_missing');
  });
});
