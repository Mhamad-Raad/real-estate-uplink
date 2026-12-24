import { describe, expect, it } from 'vitest';
import {
  AREAS,
  cashPrice,
  details,
  LATER,
  NOW,
  savedListing,
} from '../../../../tests/support/listing-fixtures.ts';
import { VersionConflictError } from '../../../shared/kernel/errors.ts';
import {
  createListing,
  ensureValidNewListing,
  ensureVersion,
  stamped,
  withDetails,
  MAX_FEATURED_MS,
  withFeatured,
  withPrice,
  withStatus,
} from './listing.ts';
import { ListingPriceError, ListingRuleError, ListingStatusError } from './listing-errors.ts';

const stamp = { actorId: 'agent-2', now: NOW };
const draft = { details, price: cashPrice, featured: null };
const newListing = { ...draft, id: 'listing-1', code: 'UPL-0001', usdToIqd: 1_500 };
const rental = { ...cashPrice, terms: { kind: 'rent', period: 'monthly' } } as const;

const ruleOf = (work: () => unknown) => {
  try {
    work();
  } catch (error) {
    if (error instanceof ListingRuleError) return error.rule;
    throw error;
  }
  return 'none';
};

describe('createListing', () => {
  it('starts a draft at version 1 with nothing attached yet', () => {
    const listing = createListing(newListing, stamp);
    expect(listing).toMatchObject({
      ...details,
      id: 'listing-1',
      code: 'UPL-0001',
      status: 'draft',
      price: cashPrice,
      priceUsdCents: 14_500_000,
      featured: null,
      photoIds: [],
      tourId: null,
      ownerAgreementMediaId: null,
      photographerId: null,
      publishedAt: null,
      closedAt: null,
      createdBy: 'agent-2',
      updatedBy: 'agent-2',
      version: 1,
      createdAt: NOW,
      updatedAt: NOW,
      isSample: false,
    });
  });

  it('works out the price in US cents from dinars', () => {
    const dinars = {
      currency: 'IQD',
      official: 220_000_000,
      ours: 210_000_000,
      terms: { kind: 'cash' },
    } as const;
    expect(createListing({ ...newListing, price: dinars }, stamp).priceUsdCents).toBe(14_000_000);
  });

  it('refuses broken facts, features, title and price', () => {
    const facts = { ...details.facts, floorNumber: 2 };
    expect(
      ruleOf(() => createListing({ ...newListing, details: { ...details, facts } }, stamp)),
    ).toBe('floor_number_not_apartment');
    const features = ['pool', 'pool'] as const;
    expect(
      ruleOf(() => createListing({ ...newListing, details: { ...details, features } }, stamp)),
    ).toBe('feature_twice');
    const title = { ckb: ' ' };
    expect(
      ruleOf(() => createListing({ ...newListing, details: { ...details, title } }, stamp)),
    ).toBe('title_missing');
    const price = { ...cashPrice, ours: cashPrice.official + 1 };
    expect(() => createListing({ ...newListing, price }, stamp)).toThrow(ListingPriceError);
  });

  it('gives a new house no Featured place: it is a draft', () => {
    const slot = { until: LATER, rank: 1 };
    expect(
      ruleOf(() => {
        ensureValidNewListing({ ...draft, featured: slot });
      }),
    ).toBe('featured_not_on_market');
    expect(ruleOf(() => createListing({ ...newListing, featured: slot }, stamp))).toBe(
      'featured_not_on_market',
    );
  });
});

describe('ensureVersion', () => {
  it('passes the version that was read and refuses any other', () => {
    expect(() => {
      ensureVersion(savedListing(), 3);
    }).not.toThrow();
    expect(() => {
      ensureVersion(savedListing(), 2);
    }).toThrow(VersionConflictError);
  });
});

describe('withDetails', () => {
  it('changes the details and nothing else', () => {
    const listing = savedListing({ status: 'published', featured: { until: LATER, rank: 2 } });
    const next = withDetails(listing, { ...details, title: { ckb: 'ناوی نوێ' } });
    expect(next).toEqual({ ...listing, title: { ckb: 'ناوی نوێ' } });
  });

  it('clears the optional fields left out', () => {
    const { deedType, address, internalNotes, ...rest } = details;
    expect([deedType, address, internalNotes]).not.toContain(undefined);
    const next = withDetails(savedListing(), rest);
    expect(next.deedType).toBeUndefined();
    expect(next.address).toBeUndefined();
    expect(next.internalNotes).toBeUndefined();
  });

  it('checks the facts against the new type', () => {
    expect(
      ruleOf(() => withDetails(savedListing(), { ...details, propertyType: 'apartment' })),
    ).toBe('land_on_apartment');
  });
});

describe('withPrice', () => {
  it('sets the price and its US cents at the given rate', () => {
    const dinars = {
      currency: 'IQD',
      official: 300_000_000,
      ours: 290_000_000,
      terms: { kind: 'cash' },
    } as const;
    expect(withPrice(savedListing(), dinars, 1_450)).toMatchObject({
      price: dinars,
      priceUsdCents: 20_000_000,
    });
  });

  it('refuses a broken price', () => {
    const price = { ...cashPrice, official: 0 };
    expect(() => withPrice(savedListing(), price, 1_500)).toThrow(ListingPriceError);
  });

  it('lets an open house change its deal', () => {
    expect(withPrice(savedListing({ status: 'published' }), rental, 1_500).price).toEqual(rental);
  });

  it('keeps the deal of a sold or rented house', () => {
    const sold = savedListing({ status: 'sold', closedAt: NOW });
    expect(() => withPrice(sold, rental, 1_500)).toThrow(
      expect.objectContaining({ details: { problems: ['deal_locked'] } }),
    );
    const rented = savedListing({ status: 'rented', price: rental, closedAt: NOW });
    expect(() => withPrice(rented, cashPrice, 1_500)).toThrow(ListingPriceError);
    expect(withPrice(sold, { ...cashPrice, ours: 14_000_000 }, 1_500).price.ours).toBe(14_000_000);
  });

  it('locks the deal by the closing date, not only by the status', () => {
    const reopened = savedListing({ status: 'published', closedAt: NOW });
    expect(() => withPrice(reopened, rental, 1_500)).toThrow(
      expect.objectContaining({ details: { problems: ['deal_locked'] } }),
    );
    expect(withPrice(savedListing({ status: 'published' }), rental, 1_500).price).toEqual(rental);
  });

  it('refuses any new price on an archived house', () => {
    const archived = savedListing({ status: 'archived' });
    expect(() => withPrice(archived, { ...cashPrice, ours: 14_000_000 }, 1_500)).toThrow(
      expect.objectContaining({ details: { problems: ['listing_archived'] } }),
    );
  });
});

const move = { now: NOW, area: AREAS.neighbourhood };
const later = { now: LATER, area: AREAS.neighbourhood };

describe('withStatus', () => {
  it('sets publishedAt the first time only', () => {
    const published = withStatus(savedListing({ status: 'in_review' }), 'published', move);
    expect(published).toMatchObject({ status: 'published', publishedAt: NOW });
    const first = new Date('2026-11-01T00:00:00Z');
    const back = withStatus(
      savedListing({ status: 'reserved', publishedAt: first }),
      'published',
      move,
    );
    expect(back.publishedAt).toEqual(first);
  });

  it('sets closedAt when sold or rented', () => {
    const live = savedListing({ status: 'published', publishedAt: NOW });
    expect(withStatus(live, 'sold', later).closedAt).toEqual(LATER);
    const rented = withStatus(savedListing({ status: 'reserved', price: rental }), 'rented', later);
    expect(rented.closedAt).toEqual(LATER);
    expect(withStatus(live, 'reserved', later).closedAt).toBeNull();
  });

  it.each(['sold', 'rented', 'archived'] as const)(
    'frees the Featured place when the house leaves the market as %s',
    (to) => {
      const rent = to === 'rented' ? { price: rental } : {};
      const featured = savedListing({
        status: 'published',
        featured: { until: LATER, rank: 1 },
        ...rent,
      });
      expect(withStatus(featured, to, move).featured).toBeNull();
    },
  );

  it('keeps the Featured place while the house stays on the market', () => {
    const featured = savedListing({ status: 'published', featured: { until: LATER, rank: 1 } });
    const reserved = withStatus(featured, 'reserved', move);
    expect(reserved.featured).toEqual(featured.featured);
    expect(withStatus(reserved, 'published', move).featured).toEqual(featured.featured);
  });

  it('refuses to publish in an archived area', () => {
    const house = savedListing({ status: 'in_review', areaId: AREAS.archived.id });
    expect(() => withStatus(house, 'published', { now: NOW, area: AREAS.archived })).toThrow(
      ListingStatusError,
    );
  });

  it('refuses steps off the machine', () => {
    expect(() => withStatus(savedListing({ status: 'draft' }), 'sold', move)).toThrow(
      ListingStatusError,
    );
  });
});

describe('withFeatured', () => {
  const live = savedListing({ status: 'published', publishedAt: NOW });

  it('puts a house on the market in the Featured row, and takes it out', () => {
    const slot = { until: LATER, rank: 3 };
    const featured = withFeatured(live, slot, NOW);
    expect(featured.featured).toEqual(slot);
    expect(withFeatured(featured, null, NOW).featured).toBeNull();
    const reserved = savedListing({ status: 'reserved' });
    expect(withFeatured(reserved, slot, NOW).featured).toEqual(slot);
  });

  it('refuses a past end and a bad rank', () => {
    expect(ruleOf(() => withFeatured(live, { until: NOW, rank: 1 }, NOW))).toBe(
      'featured_until_past',
    );
    for (const rank of [0, 101, 1.5]) {
      expect(ruleOf(() => withFeatured(live, { until: LATER, rank }, NOW))).toBe('featured_rank');
    }
  });

  it('books a Featured place at most a year ahead', () => {
    const yearOn = new Date(NOW.getTime() + MAX_FEATURED_MS);
    expect(withFeatured(live, { until: yearOn, rank: 1 }, NOW).featured?.until).toEqual(yearOn);
    const tooFar = new Date(yearOn.getTime() + 1);
    expect(ruleOf(() => withFeatured(live, { until: tooFar, rank: 1 }, NOW))).toBe(
      'featured_until_too_far',
    );
  });

  it.each(['draft', 'in_review', 'rejected', 'sold', 'rented', 'archived'] as const)(
    'refuses a %s house, which customers cannot find on the market',
    (status) => {
      const house = savedListing({ status });
      expect(ruleOf(() => withFeatured(house, { until: LATER, rank: 1 }, NOW))).toBe(
        'featured_not_on_market',
      );
      expect(withFeatured(house, null, NOW).featured).toBeNull();
    },
  );
});

describe('stamped', () => {
  it('moves to the next version, by the writer, now', () => {
    expect(stamped(savedListing(), stamp)).toMatchObject({
      version: 4,
      updatedBy: 'agent-2',
      updatedAt: NOW,
      createdBy: 'agent-1',
    });
  });
});
