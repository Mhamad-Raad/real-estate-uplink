import type { AppConfig, StaffSettings } from '@uplink/contracts';
import type { AppConfigData } from '../../application/get-app-config.ts';
import { lastChange, settingsVersion, type Settings } from '../../domain/settings.ts';

const copyValues = ({ values }: Settings) => ({
  contact: { ...values.contact },
  minSupportedVersion: { ...values.minSupportedVersion },
  usdToIqd: values.usdToIqd,
  featureFlags: { ...values.featureFlags },
  cityIds: [...values.cityIds],
});

/** The Settings screen, with who changed the exchange rate and when. */
export const presentStaffSettings = (settings: Settings): StaffSettings => {
  const rate = settings.changes.usdToIqd;
  const last = lastChange(settings);
  return {
    ...copyValues(settings),
    usdToIqdUpdatedAt: rate.updatedAt.toISOString(),
    usdToIqdUpdatedBy: rate.updatedBy,
    version: settingsVersion(settings),
    updatedAt: last.updatedAt.toISOString(),
    updatedBy: last.updatedBy,
  };
};

/**
 * What every app gets before its first screen. Built field by field: versions, who changed
 * what, and anything else staff keep never reach it.
 */
export const presentAppConfig = ({ settings, cities }: AppConfigData): AppConfig => {
  const { contact, minSupportedVersion, usdToIqd, featureFlags } = settings.values;
  return {
    contact: { phone: contact.phone, whatsapp: contact.whatsapp, email: contact.email },
    minSupportedVersion: { ios: minSupportedVersion.ios, android: minSupportedVersion.android },
    exchangeRate: { usdToIqd, updatedAt: settings.changes.usdToIqd.updatedAt.toISOString() },
    cities: cities.map(({ id, name, center, zoom, bounds }) => ({
      id,
      name: {
        ckb: name.ckb,
        ...(name.ar === undefined ? {} : { ar: name.ar }),
        ...(name.en === undefined ? {} : { en: name.en }),
      },
      center: { lat: center.lat, lng: center.lng },
      zoom,
      bounds: { west: bounds.west, south: bounds.south, east: bounds.east, north: bounds.north },
    })),
    featureFlags: { ...featureFlags },
  };
};
