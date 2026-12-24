import type { Area, AreaFields } from '../../src/modules/areas/domain/area.ts';
import type { OfferedCity } from '../../src/modules/settings/application/ports.ts';
import type { Settings, SettingsValues } from '../../src/modules/settings/domain/settings.ts';
import type { StaffContext } from '../../src/shared/kernel/staff-context.ts';
import type { StaffRole } from '../../src/shared/kernel/permissions/index.ts';

export const AT = new Date('2026-12-01T09:00:00Z');
export const GOVERNORATE_ID = '00000000-0000-7000-8000-0000000000a1';
export const CITY_ID = '00000000-0000-7000-8000-0000000000a2';
export const NEIGHBOURHOOD_ID = '00000000-0000-7000-8000-0000000000a3';
export const STAFF_ID = '00000000-0000-7000-8000-0000000000f1';

export const MAP_VIEW = {
  zoom: 12,
  bounds: { west: 45.25, south: 35.42, east: 45.62, north: 35.7 },
};

const saved = (id: string, fields: AreaFields): Area => ({
  ...fields,
  id,
  archivedAt: null,
  version: 1,
  updatedAt: AT,
});

export const governorate = () =>
  saved(GOVERNORATE_ID, {
    parentId: null,
    kind: 'governorate',
    name: { ckb: 'پارێزگای سلێمانی' },
    aliases: [],
    centroid: null,
    mapView: null,
  });

export const city = () =>
  saved(CITY_ID, {
    parentId: GOVERNORATE_ID,
    kind: 'city',
    name: { ckb: 'سلێمانی', ar: 'السليمانية', en: 'Slemani' },
    aliases: ['Sulaymaniyah'],
    centroid: { lat: 35.5613, lng: 45.4329 },
    mapView: MAP_VIEW,
  });

export const neighbourhood = () =>
  saved(NEIGHBOURHOOD_ID, {
    parentId: CITY_ID,
    kind: 'neighborhood',
    name: { ckb: 'سەرچنار', en: 'Sarchnar' },
    aliases: ['Sarchinar'],
    centroid: { lat: 35.5745, lng: 45.3905 },
    mapView: null,
  });

export const newNeighbourhood = (): AreaFields => ({
  parentId: CITY_ID,
  kind: 'neighborhood',
  name: { ckb: 'بەختیاری', ar: 'بختياري' },
  aliases: ['Bakhtiyari'],
  centroid: null,
  mapView: null,
});

export const offeredCity = (): OfferedCity => ({
  id: CITY_ID,
  name: city().name,
  center: { lat: 35.5613, lng: 45.4329 },
  ...MAP_VIEW,
});

export const settingsValues = (): SettingsValues => ({
  contact: {
    phone: '+9647500000100',
    whatsapp: '+9647500000101',
    email: 'hello.sample@example.com',
  },
  minSupportedVersion: { ios: '0.1.0', android: '0.1.0' },
  usdToIqd: 1_500,
  featureFlags: { mapSearch: true },
  cityIds: [CITY_ID],
});

export const storedSettings = (): Settings => {
  const change = { version: 1, updatedAt: AT, updatedBy: STAFF_ID };
  return {
    values: settingsValues(),
    changes: {
      contact: change,
      minSupportedVersion: change,
      usdToIqd: change,
      featureFlags: change,
      cityIds: change,
    },
  };
};

export const staffAs = (role: StaffRole, id = STAFF_ID): StaffContext => ({
  actor: { id, role },
  ip: '203.0.113.7',
  requestId: 'r-1',
});
