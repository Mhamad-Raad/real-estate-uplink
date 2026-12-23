import type { ListingWrite } from '@uplink/contracts';
import type { EditorTab } from '../../editor-tabs';

/** Which tab edits each part of the house, so a broken rule elsewhere can name where to look. */
const TAB_OF_FIELD = {
  propertyType: 'details',
  areaId: 'details',
  facts: 'details',
  features: 'details',
  deedType: 'details',
  owner: 'details',
  internalNotes: 'details',
  price: 'prices',
  location: 'location',
  locationPrecision: 'location',
  title: 'translations',
  description: 'translations',
  address: 'translations',
} as const satisfies Partial<Record<keyof ListingWrite, EditorTab>>;

const tabs = new Map<PropertyKey, EditorTab>(Object.entries(TAB_OF_FIELD));

export const tabOfField = (field: PropertyKey | undefined): EditorTab | undefined =>
  field === undefined ? undefined : tabs.get(field);
