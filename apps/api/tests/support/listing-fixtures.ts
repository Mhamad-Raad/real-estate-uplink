import type { ListingWrite } from '@uplink/contracts';
import type { Listing, ListingDetails } from '../../src/modules/listings/domain/listing.ts';
import type { ListingPrice } from '../../src/modules/listings/domain/listing-price.ts';
import type { PlaceArea } from '../../src/modules/listings/domain/listing-place.ts';
import type { StaffRole } from '../../src/shared/kernel/permissions/index.ts';
import type { StaffContext } from '../../src/shared/kernel/staff-context.ts';
import { InMemoryListingStore } from './in-memory-listings.ts';

export const NOW = new Date('2026-12-24T10:00:00Z');
export const LATER = new Date('2027-01-24T10:00:00Z');

export const AREAS = {
  governorate: {
    id: '00000000-0000-7000-a000-000000000001',
    kind: 'governorate',
    archivedAt: null,
  },
  city: { id: '00000000-0000-7000-a000-000000000002', kind: 'city', archivedAt: null },
  neighbourhood: {
    id: '00000000-0000-7000-a000-000000000003',
    kind: 'neighborhood',
    archivedAt: null,
  },
  archived: {
    id: '00000000-0000-7000-a000-000000000004',
    kind: 'neighborhood',
    archivedAt: new Date('2026-12-01T00:00:00Z'),
  },
} as const satisfies Record<string, PlaceArea>;

export const MISSING_AREA_ID = '00000000-0000-7000-a000-0000000000ff';

export const staff = (role: StaffRole, id = `${role}-1`): StaffContext => ({
  actor: { id, role },
  ip: '203.0.113.7',
  requestId: `request-${role}`,
});

export const cashPrice: ListingPrice = {
  currency: 'USD',
  official: 15_000_000,
  ours: 14_500_000,
  terms: { kind: 'cash' },
};

export const details: ListingDetails = {
  propertyType: 'house',
  facts: { bedrooms: 4, bathrooms: 3, sizeM2: 250, landM2: 300, furnished: false },
  features: ['garden', 'parking'],
  deedType: 'title_deed',
  areaId: AREAS.neighbourhood.id,
  location: { lat: 35.5613, lng: 45.4373 },
  locationPrecision: 'approximate',
  address: { ckb: 'شەقامی سالم' },
  title: { ckb: 'خانووی چوار ژوور', en: 'Four-bedroom house' },
  description: { ckb: 'خانوویەکی گەورە لە نزیک پارک.' },
  owner: { name: 'Sample Owner', phone: '+9647501234567' },
  internalNotes: 'Owner prefers calls after five.',
};

/** What the dashboard sends for a new house, as the request schema parses it. */
export const listingWrite = (overrides: Partial<ListingWrite> = {}): ListingWrite => ({
  ...details,
  features: [...details.features],
  price: cashPrice,
  featured: null,
  ...overrides,
});

export const PHOTO_IDS = [1, 2, 3, 4, 5].map(
  (n) => `00000000-0000-7000-b000-00000000000${String(n)}`,
);
export const AGREEMENT_ID = '00000000-0000-7000-9000-000000000001';

/** A saved house, by default a draft at version 3 that is ready to publish. */
export const savedListing = (overrides: Partial<Listing> = {}): Listing => ({
  ...details,
  id: '00000000-0000-7000-8000-000000000101',
  code: 'UPL-0101',
  status: 'draft',
  price: cashPrice,
  priceUsdCents: cashPrice.ours,
  featured: null,
  photoIds: PHOTO_IDS,
  tourId: null,
  ownerAgreementMediaId: AGREEMENT_ID,
  photographerId: null,
  publishedAt: null,
  closedAt: null,
  createdBy: 'agent-1',
  updatedBy: 'agent-1',
  version: 3,
  createdAt: new Date('2026-12-20T09:00:00Z'),
  updatedAt: new Date('2026-12-21T09:00:00Z'),
  isSample: false,
  ...overrides,
});

/** A store with every sample area, and the write dependencies on it at `NOW`. */
export const listingWorld = () => {
  const store = new InMemoryListingStore();
  for (const area of Object.values(AREAS)) store.areas.set(area.id, area);
  return { store, deps: store.dependencies(() => NOW) };
};
