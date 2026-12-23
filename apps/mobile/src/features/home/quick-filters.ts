import type { PropertyType } from '@uplink/contracts';
import { setDeal, setFilter, setPayment, type SearchFilters } from '@/features/search';

export type QuickFilter = 'buy' | 'installments' | 'rent' | PropertyType | 'tour';

export const QUICK_FILTERS: readonly QuickFilter[] = [
  'buy',
  'rent',
  'installments',
  'house',
  'apartment',
  'farm',
  'tour',
];

/** A shortcut sets one filter on top of the ones already chosen, then Results opens. */
export const applyQuick = (filters: SearchFilters, quick: QuickFilter): SearchFilters => {
  switch (quick) {
    case 'buy':
      return setPayment(setDeal(filters, 'sale'), undefined);
    case 'installments':
      return setPayment(filters, 'installments');
    case 'rent':
      return setDeal(filters, 'rent');
    case 'house':
    case 'apartment':
    case 'farm':
      return setFilter(filters, 'propertyTypes', [quick]);
    case 'tour':
      return setFilter(filters, 'hasTour', true);
  }
};

export const isQuickOn = (filters: SearchFilters, quick: QuickFilter): boolean => {
  switch (quick) {
    case 'buy':
      return filters.deal === 'sale' && filters.payment === undefined;
    case 'installments':
      return filters.payment === 'installments';
    case 'rent':
      return filters.deal === 'rent';
    case 'house':
    case 'apartment':
    case 'farm':
      return filters.propertyTypes?.length === 1 && filters.propertyTypes[0] === quick;
    case 'tour':
      return filters.hasTour === true;
  }
};
