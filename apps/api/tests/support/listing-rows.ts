import type { listings } from '@uplink/db';

type Insert = typeof listings.$inferInsert;

const POINT = { lng: 45.3905, lat: 35.5745 };

/** A whole house row, as the checks need it, for tests that write the table directly. */
export const houseRow = (
  fields: Pick<Insert, 'code' | 'areaId' | 'createdBy'> & Partial<Insert>,
): Insert => ({
  propertyType: 'house',
  deal: 'sale',
  payment: 'cash',
  currency: 'USD',
  officialPrice: 15_000_000,
  ourPrice: 14_500_000,
  priceUsdCents: 14_500_000,
  sizeM2: 250,
  furnished: false,
  location: POINT,
  publicLocation: POINT,
  titleI18n: { ckb: 'خانووی نموونە' },
  descriptionI18n: { ckb: 'خانوویەکی نموونە.' },
  ownerName: 'Sample Owner',
  ownerPhone: '+9647500000990',
  updatedBy: fields.createdBy,
  isSample: true,
  ...fields,
});
