import type { Money } from '@uplink/contracts';
import type { Locale } from '@uplink/i18n';
import type { ListingCardData } from '@/ui';
import houseAtDusk from '../../../assets/samples/house-1.jpg';
import whiteHouse from '../../../assets/samples/house-2.jpg';
import poolHouse from '../../../assets/samples/house-3.jpg';

const usd = (dollars: number): Money => ({ amount: dollars * 100, currency: 'USD' });
const iqd = (amount: number): Money => ({ amount, currency: 'IQD' });

const WORDS: Record<Locale, { titles: readonly [string, string, string]; area: string }> = {
  ckb: {
    titles: ['خانووی نوێ بە باخچەوە', 'ڤێلای سپی بە مەلەوانگەوە', 'خانووی یەک نهۆم بۆ کرێ'],
    area: 'سلێمانی، سەرچنار',
  },
  ar: {
    titles: ['بيت جديد مع حديقة', 'فيلا بيضاء مع مسبح', 'بيت طابق واحد للإيجار'],
    area: 'السليمانية، سرجنار',
  },
  en: {
    titles: ['New house with a garden', 'White villa with a pool', 'One-floor house to rent'],
    area: 'Slemani, Sarchnar',
  },
};

/** Made-up houses, only for looking at the kit. */
export const sampleListings = (locale: Locale): ListingCardData[] => {
  const { titles, area } = WORDS[locale];
  return [
    {
      title: titles[0],
      area,
      photo: houseAtDusk,
      facts: { bedrooms: 4, bathrooms: 3, sizeM2: 300 },
      price: {
        ours: usd(228_000),
        discount: { official: usd(240_000), savings: usd(12_000) },
        terms: { kind: 'cash' },
      },
      hasTour: true,
    },
    {
      title: titles[1],
      area,
      photo: whiteHouse,
      facts: { bedrooms: 5, bathrooms: 4, sizeM2: 420 },
      price: {
        ours: usd(78_000),
        terms: { kind: 'installments', down: usd(30_000), monthly: usd(800), months: 60 },
      },
      hasTour: true,
    },
    {
      title: titles[2],
      area,
      photo: poolHouse,
      facts: { bedrooms: 2, bathrooms: 1, sizeM2: 150 },
      price: { ours: iqd(850_000), terms: { kind: 'rent', period: 'monthly' } },
      hasTour: false,
    },
  ];
};
