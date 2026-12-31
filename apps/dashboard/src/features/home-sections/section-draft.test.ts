import {
  type HomeSectionWrite,
  homeSectionWriteSchema,
  MAX_SECTION_ITEMS,
  type SavedFilter,
  savedFilterSchema,
} from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import {
  addHouse,
  isSameSection,
  newSection,
  sectionProblems,
  withFilter,
  withType,
} from './section-draft';

const titled = { ...newSection(), title: { ckb: 'نوێترین' } };

describe('withType', () => {
  it('gives a saved search a filter and takes it away again', () => {
    const search = withType(titled, 'saved_filter');
    expect(search.filter).toEqual({ sort: 'newest' });
    expect(sectionProblems(search)).toEqual([]);
    expect(withType(search, 'hot').filter).toBeNull();
  });

  it('keeps hand-picked houses only for hand-picked', () => {
    const manual = { ...withType(titled, 'manual'), itemIds: ['a'] };
    expect(withType(manual, 'latest').itemIds).toEqual([]);
    expect(withType(manual, 'manual').itemIds).toEqual(['a']);
  });
});

describe('addHouse', () => {
  it('adds at the end, once', () => {
    const one = addHouse(withType(titled, 'manual'), 'a');
    if (typeof one === 'string') throw new Error(one);
    expect(one.itemIds).toEqual(['a']);
    expect(addHouse(one, 'a')).toBe('alreadyIn');
  });

  it('stops at the limit', () => {
    const full = {
      ...withType(titled, 'manual'),
      itemIds: Array.from({ length: MAX_SECTION_ITEMS }, (_, index) => `h${String(index)}`),
    };
    expect(addHouse(full, 'new')).toBe('full');
  });
});

describe('withFilter', () => {
  it('sets and clears a condition, and the result still parses', () => {
    const rent = withFilter({ sort: 'newest' }, 'deal', 'rent');
    expect(rent.deal).toBe('rent');
    const cleared = withFilter(rent, 'deal', undefined);
    expect(JSON.parse(JSON.stringify(cleared))).toEqual({ sort: 'newest' });
    expect(savedFilterSchema.safeParse(cleared).success).toBe(true);
  });

  it('takes out hidden conditions that no longer fit, and keeps the ones that do', () => {
    const plan = {
      sort: 'newest',
      deal: 'sale',
      payment: 'installments',
      monthlyMaxUsdCents: 50_000,
    } as const;
    const rent = withFilter(plan, 'deal', 'rent');
    expect(JSON.parse(JSON.stringify(rent))).toEqual({ sort: 'newest', deal: 'rent' });
    expect(savedFilterSchema.safeParse(rent).success).toBe(true);
    expect(withFilter(plan, 'hasTour', true)).toMatchObject(plan);
  });
});

describe('sectionProblems', () => {
  it('asks for a Kurdish title and a house for hand-picked sections', () => {
    expect(sectionProblems(newSection())).toEqual(['missingTitle']);
    expect(sectionProblems(withType(titled, 'manual'))).toEqual(['noItems']);
  });

  it('reports a filter that cannot be, like a rent period on a sale', () => {
    const search = withType(titled, 'saved_filter');
    const filter = { sort: 'newest', deal: 'sale', rentPeriod: 'monthly' } as const;
    expect(sectionProblems({ ...search, filter })).toEqual(['invalid']);
  });

  it('passes a section the contract accepts', () => {
    expect(homeSectionWriteSchema.safeParse(titled).success).toBe(true);
    expect(sectionProblems(titled)).toEqual([]);
  });
});

describe('isSameSection', () => {
  const searching = (filter: SavedFilter): HomeSectionWrite => ({ ...newSection(), filter });

  it('looks at the values, not at the order they were set in or at unset ones', () => {
    const first = searching({ sort: 'newest', deal: 'sale' });
    expect(isSameSection(first, searching({ deal: 'sale', sort: 'newest' }))).toBe(true);
    expect(isSameSection(first, searching({ sort: 'newest', deal: 'rent' }))).toBe(false);
    expect(isSameSection(first, { ...first, itemIds: ['a'] })).toBe(false);
  });
});
