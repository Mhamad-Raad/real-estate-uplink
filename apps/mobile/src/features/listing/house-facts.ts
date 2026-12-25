import type { ListingDetail } from '@uplink/contracts';
import { formatArea, formatNumber, isolateLtr, type Locale } from '@uplink/i18n';
import type { useTranslation } from 'react-i18next';
import type { IconName } from '@/ui';

type Translate = ReturnType<typeof useTranslation>['t'];

const FACT_KEYS = [
  'type',
  'bedrooms',
  'bathrooms',
  'size',
  'land',
  'floors',
  'floorNumber',
  'yearBuilt',
  'furnished',
  'deed',
] as const;
type FactKey = (typeof FACT_KEYS)[number];

export type HouseFact = {
  readonly key: FactKey;
  readonly icon: IconName;
  readonly label: string;
  readonly value: string;
};

const ICONS: Readonly<Record<FactKey, IconName>> = {
  type: 'house',
  bedrooms: 'bed',
  bathrooms: 'bath',
  size: 'size',
  land: 'land',
  floors: 'floors',
  floorNumber: 'floors',
  yearBuilt: 'calendar',
  furnished: 'furnished',
  deed: 'deed',
};

const maybe = <Value>(value: Value | undefined, show: (value: Value) => string) =>
  value === undefined ? undefined : show(value);

type FactSource = Pick<ListingDetail, 'propertyType' | 'facts' | 'deedType'>;

/** The facts of a house in display order. Facts the house does not have are left out. */
export const houseFacts = (
  { propertyType, facts, deedType }: FactSource,
  locale: Locale,
  t: Translate,
): HouseFact[] => {
  const values: Readonly<Record<FactKey, string | undefined>> = {
    type: t(`types.${propertyType}`),
    bedrooms: maybe(facts.bedrooms, formatNumber),
    bathrooms: maybe(facts.bathrooms, formatNumber),
    size: formatArea(facts.sizeM2, locale),
    land: maybe(facts.landM2, (m2) => formatArea(m2, locale)),
    floors: maybe(facts.floors, formatNumber),
    floorNumber: maybe(facts.floorNumber, (floor) =>
      floor === 0 ? t('listing.facts.groundFloor') : formatNumber(floor),
    ),
    // A year is never grouped: 2015, not 2,015.
    yearBuilt: maybe(facts.yearBuilt, (year) => isolateLtr(String(year))),
    furnished: t(facts.furnished ? 'listing.yes' : 'listing.no'),
    deed: maybe(deedType, (deed) => t(`listing.deed.${deed}`)),
  };
  return FACT_KEYS.flatMap((key) => {
    const value = values[key];
    return value === undefined
      ? []
      : [{ key, icon: ICONS[key], label: t(`listing.facts.${key}`), value }];
  });
};
