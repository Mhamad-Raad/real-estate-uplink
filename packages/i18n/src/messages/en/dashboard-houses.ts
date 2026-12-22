import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardHouses as source } from '../ckb/dashboard-houses.ts';

export const dashboardHouses = {
  dashboardHouses: {
    edit: 'Edit {{code}}',
    editorTitle: 'House {{code}}',
    sections: 'House sections',
    tabs: {
      details: 'Details',
      prices: 'Prices',
      location: 'Location',
      photos: 'Photos',
      tour: '360° tour',
      translations: 'Translations',
      history: 'History',
    },
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
