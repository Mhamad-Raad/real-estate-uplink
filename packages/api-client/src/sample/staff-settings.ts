import {
  type SettingsRuleCode,
  type StaffSettings,
  type UpdateSettingsRequest,
  toUsdCents,
  updateSettingsRequestSchema,
} from '@uplink/contracts';
import type { StaffApi } from '../port.ts';
import {
  type SampleStore,
  answer,
  checkVersion,
  parseInput,
  record,
  sampleError,
} from './store.ts';

/** The same value, whatever order the keys of its objects come in. */
const canonical = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(canonical);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([key, field]) => [key, canonical(field)]),
  );
};
const same = (a: unknown, b: unknown) =>
  JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));

const isReadyCity = (store: SampleStore) => (cityId: string) =>
  store.state.areas.some(
    (area) =>
      area.id === cityId &&
      area.kind === 'city' &&
      area.archivedAt === null &&
      area.centroid !== null &&
      area.mapView !== null,
  );

/**
 * Saves the Settings screen as the API does: nothing changes when nothing differs, and the cities
 * are checked only when they change. A new exchange rate moves every listing's US price, as the
 * API's job will.
 */
const updateSettings = (store: SampleStore, request: UpdateSettingsRequest): StaffSettings => {
  const { version, ...fields } = parseInput(updateSettingsRequestSchema, request);
  const { state } = store;
  const current = state.settings;
  checkVersion(current, version);
  const { contact, minSupportedVersion, usdToIqd, featureFlags, cityIds } = current;
  if (same(fields, { contact, minSupportedVersion, usdToIqd, featureFlags, cityIds })) {
    return current;
  }
  if (!same(fields.cityIds, cityIds) && !fields.cityIds.every(isReadyCity(store))) {
    const rule: SettingsRuleCode = 'city_not_ready';
    throw sampleError('VALIDATION_FAILED', 'Only active cities with a map view can be offered.', {
      rule,
    });
  }
  const at = store.now().toISOString();
  const rateChanged = fields.usdToIqd !== current.usdToIqd;
  state.settings = {
    ...fields,
    usdToIqdUpdatedAt: rateChanged ? at : current.usdToIqdUpdatedAt,
    usdToIqdUpdatedBy: rateChanged ? store.actor.id : current.usdToIqdUpdatedBy,
    version: version + 1,
    updatedAt: at,
    updatedBy: store.actor.id,
  };
  if (rateChanged) {
    state.listings = state.listings.map((listing) => ({
      ...listing,
      priceUsdCents: toUsdCents(
        { amount: listing.price.ours, currency: listing.price.currency },
        fields.usdToIqd,
      ),
    }));
  }
  record(store, {
    action: 'update',
    entity: 'settings',
    entityId: store.settingsId,
    // Not a word for people: the Activity screen names settings entries by their entity.
    entityLabel: 'settings',
    changes: rateChanged
      ? [{ field: 'usdToIqd', before: current.usdToIqd, after: fields.usdToIqd }]
      : [],
  });
  return state.settings;
};

export const sampleSettingsApi = (
  store: SampleStore,
): Pick<StaffApi, 'getSettings' | 'updateSettings'> => ({
  getSettings: (options) => answer(store, options, () => store.state.settings),
  updateSettings: (request, options) =>
    answer(store, options, () => updateSettings(store, request)),
});
