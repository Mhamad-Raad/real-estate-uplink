import type { City, MapView, StaffArea } from '../area.ts';
import type { I18nText } from '../shared/text.ts';
import { sampleId } from './random.ts';

/*
 * Sample areas: the two cities we serve and real neighbourhoods in them. Centres are rough. The
 * Kurdish and Arabic spellings are drafts for a native speaker to check.
 */

type PlaceRow = readonly [
  key: string,
  name: I18nText,
  lat: number,
  lng: number,
  aliases?: string[],
];

const SLEMANI: PlaceRow = [
  'slemani',
  { ckb: 'سلێمانی', ar: 'السليمانية', en: 'Slemani' },
  35.5613,
  45.4329,
  ['Sulaymaniyah', 'Sulaimani'],
];
const ERBIL: PlaceRow = [
  'erbil',
  { ckb: 'هەولێر', ar: 'أربيل', en: 'Erbil' },
  36.1911,
  44.0092,
  ['Hawler', 'Arbil'],
];

const NEIGHBOURHOODS: Readonly<Record<'slemani' | 'erbil', readonly PlaceRow[]>> = {
  slemani: [
    ['sarchnar', { ckb: 'سەرچنار', ar: 'سرچنار', en: 'Sarchnar' }, 35.5745, 45.3905, ['Sarchinar']],
    ['bakhtiari', { ckb: 'بەختیاری', ar: 'بختياري', en: 'Bakhtiari' }, 35.5552, 45.4117],
    ['raparin', { ckb: 'ڕاپەڕین', ar: 'رابرين', en: 'Raparin' }, 35.5768, 45.4502],
    ['ashti', { ckb: 'ئاشتی', ar: 'آشتي', en: 'Ashti' }, 35.5481, 45.4455],
    ['bakrajo', { ckb: 'بەکرەجۆ', ar: 'بكرجو', en: 'Bakrajo' }, 35.5357, 45.3321, ['Bakrajw']],
    ['kareza-wshk', { ckb: 'کارێزەوشک', ar: 'كاريزة وشك', en: 'Kareza Wshk' }, 35.5652, 45.4688],
  ],
  erbil: [
    ['ankawa', { ckb: 'عەنکاوە', ar: 'عنكاوا', en: 'Ankawa' }, 36.2291, 43.9984, ['Ainkawa']],
    ['dream-city', { ckb: 'دریم سیتی', ar: 'دريم سيتي', en: 'Dream City' }, 36.2105, 43.9571],
    [
      'english-village',
      { ckb: 'گوندی ئینگلیزی', ar: 'القرية الإنكليزية', en: 'English Village' },
      36.2148,
      43.9893,
    ],
    [
      'italian-village',
      { ckb: 'گوندی ئیتاڵی', ar: 'القرية الإيطالية', en: 'Italian Village' },
      36.2406,
      44.0402,
    ],
    ['iskan', { ckb: 'ئیسکان', ar: 'الإسكان', en: 'Iskan' }, 36.1797, 44.0315],
    ['brayati', { ckb: 'برایەتی', ar: 'برايتي', en: 'Brayati' }, 36.1834, 44.0127],
    ['kasnazan', { ckb: 'کەسنەزان', ar: 'كسنزان', en: 'Kasnazan' }, 36.2362, 44.1054],
  ],
};

export const SAMPLE_CITY_KEYS = ['slemani', 'erbil'] as const;
export type SampleCityKey = (typeof SAMPLE_CITY_KEYS)[number];
const CITY_ROWS: Readonly<Record<SampleCityKey, PlaceRow>> = { slemani: SLEMANI, erbil: ERBIL };

export const sampleAreaId = (key: string) => sampleId(`area:${key}`);

const SAMPLE_UPDATED_AT = '2026-12-01T09:00:00.000Z';

/** The map view the map spike settled on for each city. */
const MAP_VIEWS: Readonly<Record<SampleCityKey, MapView>> = {
  slemani: { zoom: 12, bounds: { west: 45.25, south: 35.42, east: 45.62, north: 35.7 } },
  erbil: { zoom: 11.6, bounds: { west: 43.8, south: 36.04, east: 44.22, north: 36.34 } },
};

const area = (
  [key, name, lat, lng, aliases = []]: PlaceRow,
  kind: StaffArea['kind'],
  parentKey: string | null,
  mapView: MapView | null = null,
): StaffArea => ({
  id: sampleAreaId(key),
  parentId: parentKey === null ? null : sampleAreaId(parentKey),
  kind,
  name,
  aliases,
  centroid: { lat, lng },
  mapView,
  archivedAt: null,
  version: 1,
  updatedAt: SAMPLE_UPDATED_AT,
});

const governorate = ([key, name, lat, lng]: PlaceRow): PlaceRow => [
  `${key}-governorate`,
  {
    ckb: `پارێزگای ${name.ckb}`,
    ar: `محافظة ${name.ar ?? name.ckb}`,
    en: `${name.en ?? key} Governorate`,
  },
  lat,
  lng,
];

/** Governorates, then cities, then neighbourhoods, for Slemani and Erbil. */
export const sampleAreas = (): StaffArea[] =>
  SAMPLE_CITY_KEYS.flatMap((cityKey) => {
    const city = CITY_ROWS[cityKey];
    const parent = governorate(city);
    return [
      area(parent, 'governorate', null),
      area(city, 'city', parent[0], MAP_VIEWS[cityKey]),
      ...NEIGHBOURHOODS[cityKey].map((row) => area(row, 'neighborhood', cityKey)),
    ];
  });

/** The cities in the app config, with their map views. */
export const sampleCities = (): City[] =>
  SAMPLE_CITY_KEYS.map((key) => {
    const [, name, lat, lng] = CITY_ROWS[key];
    return { id: sampleAreaId(key), name, center: { lat, lng }, ...MAP_VIEWS[key] };
  });

/** Neighbourhood keys per city, for the listings. */
export const SAMPLE_NEIGHBOURHOODS: Readonly<Record<SampleCityKey, readonly string[]>> = {
  slemani: NEIGHBOURHOODS.slemani.map(([key]) => key),
  erbil: NEIGHBOURHOODS.erbil.map(([key]) => key),
};
