import type { ListingHistoryChange, ListingHistoryPart } from '@uplink/contracts';
import { formatMoney, type Locale } from '@uplink/i18n';
import type { ParseKeys, TFunction } from 'i18next';

type Context = { readonly t: TFunction; readonly locale: Locale };

/** Each part by the word its field has in the editor. */
const PART_WORDS = {
  terms: 'dashboardHouses.history.fields.terms',
  propertyType: 'dashboardHouses.details.type',
  facts: 'dashboardHouses.history.fields.facts',
  features: 'dashboardHouses.details.features',
  deedType: 'dashboardHouses.details.deed',
  area: 'dashboardHouses.details.area',
  location: 'dashboardHouses.tabs.location',
  address: 'dashboardHouses.translations.address',
  title: 'dashboardHouses.translations.title',
  description: 'dashboardHouses.translations.description',
  owner: 'dashboardHouses.details.owner',
  internalNotes: 'dashboardHouses.details.notes',
  featured: 'dashboardHouses.history.fields.featured',
  photographer: 'dashboardHouses.photographer.label',
  photos: 'dashboardHouses.history.fields.photos',
  agreement: 'dashboardHouses.history.fields.agreement',
} as const satisfies Record<ListingHistoryPart, ParseKeys>;

type ValueChange = Exclude<ListingHistoryChange, { field: ListingHistoryPart }>;

const hasValues = (change: ListingHistoryChange): change is ValueChange => 'after' in change;

const valuesOf = (change: ValueChange, { t, locale }: Context) =>
  change.field === 'status'
    ? {
        before: t(`dashboardHouses.status.${change.before}`),
        after: t(`dashboardHouses.status.${change.after}`),
      }
    : { before: formatMoney(change.before, locale), after: formatMoney(change.after, locale) };

/** What changed, a line each: the status and prices with their values, then the other parts' names. */
export const changeLines = (
  changes: readonly ListingHistoryChange[],
  context: Context,
): string[] => {
  const { t } = context;
  const valued = changes
    .filter(hasValues)
    .map(
      (change) =>
        `${t(`dashboardHouses.history.fields.${change.field}`)}: ${t(
          'dashboardHouses.history.change',
          valuesOf(change, context),
        )}`,
    );
  const parts = changes.flatMap((change) => (hasValues(change) ? [] : t(PART_WORDS[change.field])));
  if (parts.length === 0) return valued;
  const names = parts.join(t('dashboardHouses.history.separator'));
  return [...valued, t('dashboardHouses.history.changed', { parts: names })];
};
