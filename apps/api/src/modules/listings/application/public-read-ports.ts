import type { ListingFilters, ListingSort } from '@uplink/contracts';
import type { Facts } from '../domain/listing-facts.ts';
import type { ListingPrice } from '../domain/listing-price.ts';
import type {
  Currency,
  DeedType,
  FeatureCode,
  GeoPoint,
  I18nText,
  LocationPrecision,
  PropertyType,
  PublicListingStatus,
} from '../domain/vocabulary.ts';
import type { ListingPhoto } from './read-ports.ts';

/*
 * What customers may read of a house. These shapes have no field for the owner, the notes, who
 * worked on it or the exact place of a hidden house, and the adapter never selects those columns,
 * so a mistake further out has nothing private to show.
 */

type NamedPlace = { readonly id: string; readonly name: I18nText };

/** A house as lists show it. */
export type PublicHouseSummary = {
  readonly id: string;
  readonly code: string;
  readonly status: PublicListingStatus;
  readonly propertyType: PropertyType;
  readonly title: I18nText;
  readonly area: NamedPlace;
  readonly city: NamedPlace;
  readonly price: ListingPrice;
  readonly facts: Pick<Facts, 'bedrooms' | 'bathrooms' | 'sizeM2'>;
  /** The first ready photo. */
  readonly cover: ListingPhoto;
  /** Rooms in the published tour; 0 without one. */
  readonly tourSceneCount: number;
  readonly featuredUntil: Date | null;
  readonly publishedAt: Date;
  readonly isSample: boolean;
};

export type ShownPhotos = readonly [ListingPhoto, ...ListingPhoto[]];

/** A house as its page shows it. */
export type PublicHouse = Omit<PublicHouseSummary, 'cover' | 'facts'> & {
  readonly facts: Facts;
  /** Ready photos in order, the cover first. */
  readonly photos: ShownPhotos;
  readonly description: I18nText;
  /** Null when there is none, and when the exact place is hidden: a street name gives it away. */
  readonly address: I18nText | null;
  readonly features: readonly FeatureCode[];
  readonly deedType: DeedType | null;
  readonly place: { readonly precision: LocationPrecision; readonly publicPoint: GeoPoint };
};

export type PublicHousePin = {
  readonly id: string;
  readonly code: string;
  readonly propertyType: PropertyType;
  readonly publicPoint: GeoPoint;
  readonly precision: LocationPrecision;
  readonly price: { readonly amount: number; readonly currency: Currency };
};

/** The most a customer pays in an installment plan, in US cents, at the rate of today. */
export type InstallmentLimits = {
  readonly downPaymentMaxUsdCents?: number | undefined;
  readonly monthlyMaxUsdCents?: number | undefined;
  readonly usdToIqd: number;
};

/**
 * What a search looks for, always in one city. `words` are normalised search words; each must be
 * in the house's own search text, or in its area's or city's.
 */
export type PublicHouseFilter = Omit<
  ListingFilters,
  'q' | 'sort' | 'downPaymentMaxUsdCents' | 'monthlyMaxUsdCents'
> & {
  readonly words: readonly string[];
  readonly installments: InstallmentLimits | null;
};

/**
 * Where a page ended: what the sort goes by (null for newest first, which goes by the time
 * alone), then the publish time in microseconds and the code, which order the ties.
 */
export type PublicPosition = {
  readonly sortValue: number | null;
  readonly publishedAt: number;
  readonly code: string;
};

export type PublicSlice = { readonly after: PublicPosition | null; readonly limit: number };

export type PublicHousePage = {
  readonly items: readonly PublicHouseSummary[];
  /** Null on the last page. */
  readonly next: PublicPosition | null;
};

/** The house others are compared with. */
export type SimilarTo = {
  readonly id: string;
  readonly cityId: string;
  readonly propertyType: PropertyType;
  readonly price: ListingPrice;
  readonly priceUsdCents: number;
};

/**
 * Reads the houses customers may see: in a public status, published once, not deleted, and with a
 * ready photo. The map box compares with the public point only (snapped when the place is hidden),
 * so boxes that shrink step by step never find a hidden house. Ties go newest first, then by code.
 */
export type PublicHouseSearch = {
  readonly list: (
    filter: PublicHouseFilter,
    sort: ListingSort,
    slice: PublicSlice,
  ) => Promise<PublicHousePage>;
  readonly pins: (
    filter: PublicHouseFilter,
    sort: ListingSort,
    limit: number,
  ) => Promise<readonly PublicHousePin[]>;
  readonly findByCode: (code: string) => Promise<PublicHouse | null>;
  /** The house a code names, as `similar` needs it, or null when customers may not see it. */
  readonly findSubject: (code: string) => Promise<SimilarTo | null>;
  /**
   * Other houses in the city on the same terms (cash, installments, or rent for the same period),
   * nearest price first.
   * The price difference of another type counts `otherTypeWeight` times.
   */
  readonly similar: (
    subject: SimilarTo,
    options: { readonly otherTypeWeight: number; readonly limit: number },
  ) => Promise<readonly PublicHouseSummary[]>;
};
