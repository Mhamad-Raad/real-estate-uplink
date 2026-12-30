import type { PublicHouse } from '../../src/modules/listings/application/public-read-ports.ts';
import { cashPrice, NOW } from './listing-fixtures.ts';

/** A public house as the reads give it; `n` makes the id and the code. */
export const publicHouse = (n: number, overrides: Partial<PublicHouse> = {}): PublicHouse => ({
  id: `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`,
  code: `UPL-${String(n).padStart(4, '0')}`,
  status: 'published',
  propertyType: 'house',
  title: { ckb: 'خانوو', en: `House ${n}` },
  area: { id: '00000000-0000-7000-8000-0000000000a3', name: { ckb: 'سەرچنار' } },
  city: { id: '00000000-0000-7000-8000-0000000000a2', name: { ckb: 'سلێمانی' } },
  price: cashPrice,
  facts: { bedrooms: 4, bathrooms: 3, sizeM2: 250, landM2: 300, furnished: false },
  photos: [
    {
      id: '00000000-0000-7000-8000-0000000000b1',
      width: 1200,
      height: 900,
      placeholder: null,
      variants: [{ width: 600, key: 'samples/photos/house.jpg' }],
    },
  ],
  tourSceneCount: 0,
  featuredUntil: null,
  publishedAt: NOW,
  isSample: false,
  description: { ckb: 'خانوویەکی گەورە' },
  address: null,
  features: ['garden'],
  deedType: null,
  place: { precision: 'approximate', publicPoint: { lat: 35.565, lng: 45.435 } },
  ...overrides,
});
