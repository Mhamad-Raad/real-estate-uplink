import {
  type FeatureListingRequest,
  type ListingStatus,
  type ListingWrite,
  type PriceChange,
  type PriceHistoryField,
  type SetListingPricesRequest,
  type StaffListing,
  type StaffPrice,
  type UnfeatureListingRequest,
  MAX_FEATURED_DAYS,
  dealOf,
  featureListingRequestSchema,
  priceHistoryFieldSchema,
  setListingPricesRequestSchema,
  toUsdCents,
  unfeatureListingRequestSchema,
} from '@uplink/contracts';
import {
  type SampleStore,
  checkVersion,
  paginate,
  parseInput,
  record,
  sampleError,
} from './store.ts';

/** JSON with keys in one order and no undefined fields, so equal values print the same. */
export const canonical = (value: unknown) =>
  JSON.stringify(value, (_key, field: unknown) =>
    typeof field === 'object' && field !== null && !Array.isArray(field)
      ? Object.fromEntries(
          Object.entries(field)
            .filter(([, inner]) => inner !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : field,
  );

export const isSameValue = (a: unknown, b: unknown) => canonical(a) === canonical(b);

const WRITE_KEYS = [
  'propertyType',
  'price',
  'facts',
  'deedType',
  'areaId',
  'location',
  'locationPrecision',
  'address',
  'title',
  'description',
  'owner',
  'internalNotes',
  'featured',
] as const satisfies readonly (keyof ListingWrite)[];

/** Whether a save changes nothing; as in the API, the order of the features means nothing. */
export const isUnchanged = (current: StaffListing, fields: ListingWrite) =>
  WRITE_KEYS.every((key) => isSameValue(current[key], fields[key])) &&
  isSameValue([...current.features].sort(), [...fields.features].sort());

/**
 * Fields every write sets: who, when and the next version. The price in US cents follows today's
 * rate only when the price changed, as in the API (the recompute job follows the rate).
 */
export const stamped = (
  store: SampleStore,
  before: StaffListing | null,
  listing: StaffListing,
): StaffListing => ({
  ...listing,
  priceUsdCents:
    before !== null && isSameValue(before.price, listing.price)
      ? before.priceUsdCents
      : toUsdCents(
          { amount: listing.price.ours, currency: listing.price.currency },
          store.state.settings.usdToIqd,
        ),
  version: before === null ? listing.version : before.version + 1,
  updatedBy: store.actor.id,
  updatedAt: store.now().toISOString(),
});

const valueOf = ({ official, ours, terms }: StaffPrice, field: PriceHistoryField) => {
  switch (field) {
    case 'official':
      return official;
    case 'ours':
      return ours;
    case 'downPayment':
      return terms.kind === 'installments' ? terms.downPayment : null;
    case 'monthlyPayment':
      return terms.kind === 'installments' ? terms.monthlyPayment : null;
    case 'months':
      return terms.kind === 'installments' ? terms.months : null;
    case 'deposit':
      return terms.kind === 'rent' ? (terms.deposit ?? null) : null;
  }
};

const basisOf = ({ currency, terms }: StaffPrice) => ({
  currency,
  deal: dealOf(terms),
  rentPeriod: terms.kind === 'rent' ? terms.period : null,
});

/**
 * The history rows of a price change, as the API keeps them: a change of currency, deal or rent
 * period ends the old values and starts the new ones, so a row never compares two kinds of amount.
 */
export const recordPriceHistory = (
  store: SampleStore,
  listingId: string,
  before: StaffPrice | null,
  after: StaffPrice,
) => {
  const changedAt = store.now().toISOString();
  const rows = (from: StaffPrice | null, to: StaffPrice | null, basis = basisOf(to ?? after)) =>
    priceHistoryFieldSchema.options.flatMap((field) => {
      const oldValue = from === null ? null : valueOf(from, field);
      const newValue = to === null ? null : valueOf(to, field);
      if (oldValue === newValue) return [];
      const id = store.newId('price');
      const change: PriceChange = {
        id,
        field,
        oldValue,
        newValue,
        ...basis,
        changedBy: store.actor.id,
        changedAt,
      };
      return [{ listingId, change }];
    });
  const sameBasis = before !== null && isSameValue(basisOf(before), basisOf(after));
  const changes =
    before === null || sameBasis
      ? rows(before, after)
      : [...rows(before, null, basisOf(before)), ...rows(null, after)];
  store.state.priceHistory = [...changes.reverse(), ...store.state.priceHistory];
};

export const priceHistoryOf = (store: SampleStore, listingId: string): PriceChange[] =>
  store.state.priceHistory.flatMap((row) => (row.listingId === listingId ? [row.change] : []));

/** The house rules a new price must keep beside the form's own checks, as the API keeps them. */
export const checkPrice = (current: StaffListing, price: StaffPrice) => {
  const problem =
    current.status === 'archived'
      ? 'listing_archived'
      : current.closedAt !== null && dealOf(price.terms) !== dealOf(current.price.terms)
        ? 'deal_locked'
        : null;
  if (problem !== null) {
    throw sampleError('LISTING_PRICE_INVALID', 'That price cannot be set now.', {
      problems: [problem],
    });
  }
};

/** Only houses customers can find on the market get a Featured place, as in the API. */
export const isOnMarket = (status: ListingStatus) =>
  status === 'published' || status === 'reserved';

const featuredRefusal = (rule: string, message: string) =>
  sampleError('VALIDATION_FAILED', message, { rule });

/** A new Featured place: on the market, in the future, at most a year ahead. */
export const checkFeatured = (
  store: SampleStore,
  current: StaffListing,
  featured: NonNullable<StaffListing['featured']>,
) => {
  if (!isOnMarket(current.status)) {
    throw featuredRefusal('featured_not_on_market', 'Only a house on the market can be featured.');
  }
  const until = Date.parse(featured.until);
  const now = store.now().getTime();
  if (until <= now) throw featuredRefusal('featured_until_past', 'Pick an end in the future.');
  if (until > now + MAX_FEATURED_DAYS * 24 * 60 * 60 * 1000) {
    throw featuredRefusal('featured_until_too_far', 'Pick an end at most a year ahead.');
  }
};

/** The activity log's lines for a new price; amounts carry their currency so units never mix. */
export const activityPriceChanges = (before: StaffPrice, after: StaffPrice) => {
  const money = (price: StaffPrice, amount: number) => `${String(amount)} ${price.currency}`;
  return [
    {
      field: 'official',
      before: money(before, before.official),
      after: money(after, after.official),
    },
    { field: 'ours', before: money(before, before.ours), after: money(after, after.ours) },
    { field: 'terms', before: JSON.stringify(before.terms), after: JSON.stringify(after.terms) },
  ].filter((change) => change.before !== change.after);
};

type Replace = (store: SampleStore, listing: StaffListing) => StaffListing;

const setPrices = (
  store: SampleStore,
  current: StaffListing,
  request: SetListingPricesRequest,
  replace: Replace,
) => {
  const { version, price } = parseInput(setListingPricesRequestSchema, request);
  checkVersion(current, version);
  if (isSameValue(price, current.price)) return current;
  checkPrice(current, price);
  const saved = stamped(store, current, { ...current, price });
  recordPriceHistory(store, current.id, current.price, price);
  record(store, {
    action: 'change_price',
    entity: 'listing',
    entityId: current.id,
    entityLabel: current.code,
    changes: activityPriceChanges(current.price, price),
  });
  return replace(store, saved);
};

const setFeatured = (
  store: SampleStore,
  current: StaffListing,
  featured: StaffListing['featured'],
  replace: Replace,
) => {
  if (isSameValue(featured, current.featured)) return current;
  if (featured !== null) checkFeatured(store, current, featured);
  const saved = stamped(store, current, { ...current, featured });
  record(store, {
    action: 'update',
    entity: 'listing',
    entityId: current.id,
    entityLabel: current.code,
    changes: [{ field: 'featured', before: null, after: null }],
  });
  return replace(store, saved);
};

/** Price and Featured writes of the sample API, given how it finds and replaces a house. */
export const sampleListingPriceWrites = (
  find: (store: SampleStore, id: string) => StaffListing,
  replace: Replace,
) => ({
  setPrices: (store: SampleStore, id: string, request: SetListingPricesRequest) =>
    setPrices(store, find(store, id), request, replace),
  feature: (store: SampleStore, id: string, request: FeatureListingRequest) => {
    const { version, featured } = parseInput(featureListingRequestSchema, request);
    const current = find(store, id);
    checkVersion(current, version);
    return setFeatured(store, current, featured, replace);
  },
  unfeature: (store: SampleStore, id: string, request: UnfeatureListingRequest) => {
    const { version } = parseInput(unfeatureListingRequestSchema, request);
    const current = find(store, id);
    checkVersion(current, version);
    return setFeatured(store, current, null, replace);
  },
  listPrices: (store: SampleStore, id: string, page: Parameters<typeof paginate>[1]) => {
    find(store, id);
    return paginate(priceHistoryOf(store, id), page);
  },
});
