import type { Locale } from '@uplink/i18n';
import type { Expression } from './expression.ts';

const field = (name: string): Expression => ['get', name];

/**
 * Street and place names in the app's language, falling back to the local name. The tiles have
 * no Sorani names (`name:ckb`) yet, but in Slemani and Erbil the local name is usually Sorani.
 */
export const placeName = (locale: Locale): Expression => {
  switch (locale) {
    case 'ckb':
      return ['coalesce', field('name:ckb'), field('name'), field('name:ar')];
    case 'ar':
      return ['coalesce', field('name:ar'), field('name')];
    case 'en':
      return ['coalesce', field('name:en'), field('name_en'), field('name:latin'), field('name')];
  }
};
