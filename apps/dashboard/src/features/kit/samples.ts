import type { Money } from '@uplink/contracts';
import type { Locale } from '@uplink/i18n';

export type SampleHouse = {
  readonly code: string;
  readonly title: string;
  readonly area: string;
  readonly status: 'new' | 'reserved' | 'sold';
  readonly price: Money;
};

const WORDS: Record<Locale, { titles: readonly [string, string, string]; area: string }> = {
  ckb: {
    titles: ['خانووی نوێ بە باخچەوە', 'ڤێلای سپی بە مەلەوانگەوە', 'شوقەی سێ ژووری'],
    area: 'سلێمانی، سەرچنار',
  },
  ar: {
    titles: ['بيت جديد مع حديقة', 'فيلا بيضاء مع مسبح', 'شقة بثلاث غرف'],
    area: 'السليمانية، سرجنار',
  },
  en: {
    titles: ['New house with a garden', 'White villa with a pool', 'Three-room apartment'],
    area: 'Slemani, Sarchnar',
  },
};

/** Made-up houses, only for looking at the kit. */
export const sampleHouses = (locale: Locale): SampleHouse[] => {
  const { titles, area } = WORDS[locale];
  return [
    {
      code: 'UPL-0123',
      title: titles[0],
      area,
      status: 'new',
      price: { amount: 22_800_000, currency: 'USD' },
    },
    {
      code: 'UPL-0124',
      title: titles[1],
      area,
      status: 'reserved',
      price: { amount: 7_800_000, currency: 'USD' },
    },
    {
      code: 'UPL-0125',
      title: titles[2],
      area,
      status: 'sold',
      price: { amount: 95_000_000, currency: 'IQD' },
    },
  ];
};
