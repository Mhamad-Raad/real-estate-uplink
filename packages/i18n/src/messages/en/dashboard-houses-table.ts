import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardHousesTable as source } from '../ckb/dashboard-houses-table.ts';

/** The Houses table: search, filters, columns, paging and row actions. */
export const dashboardHousesTable = {
  dashboardHousesTable: {
    label: 'Houses',
    search: { label: 'Search by code or title', placeholder: 'For example UPL-0012' },
    filters: {
      label: 'Filters',
      status: 'Status',
      deal: 'Deal',
      type: 'Type',
      city: 'City',
      area: 'Neighbourhood',
      all: 'All',
      areaNeedsCity: 'Pick a city first',
      clear: 'Clear filters',
    },
    deal: { sale: 'For sale', rent: 'For rent', installments: 'Installments' },
    columns: {
      photo: 'Photo',
      code: 'Code',
      title: 'Title',
      place: 'Place',
      type: 'Type',
      deal: 'Deal',
      price: 'Price through us',
      status: 'Status',
      updated: 'Last change',
      actions: 'Actions',
    },
    place: '{{area}}, {{city}}',
    sortBy: 'Sort by {{column}}',
    actions: {
      open: 'Actions for {{code}}',
      copy: 'Copy code',
      copied: '{{code}} copied',
      copyFailed: 'Could not copy the code',
    },
    pager: {
      label: 'Pages',
      previous: 'Previous page',
      next: 'Next page',
      showing: 'Houses {{from}} to {{to}}',
      nextFailed: 'Could not load more houses.',
    },
    empty: {
      title: 'No houses yet',
      body: 'Houses show here once they are added.',
      filteredTitle: 'No houses match these filters',
      filteredBody: 'Try other filters or clear them.',
    },
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
