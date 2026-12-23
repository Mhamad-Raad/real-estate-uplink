import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardOverview as source } from '../ckb/dashboard-overview.ts';

export const dashboardOverview = {
  dashboardOverview: {
    counters: {
      label: 'Numbers',
      newLeads: 'New leads',
      newSubmissions: 'New submissions',
      publishedHouses: 'Published houses',
      views: 'Views in 14 days',
    },
    chart: {
      title: 'Last 14 days',
      series: 'What to show',
      leads: 'Leads',
      views: 'Views',
      showTable: 'As a table',
      showChart: 'As a chart',
      day: 'Day',
      count: 'Count',
      leadsCount_one: '{{value}} lead',
      leadsCount_other: '{{value}} leads',
      viewsCount_one: '{{value}} view',
      viewsCount_other: '{{value}} views',
      emptyLeads: 'No leads in the last 14 days.',
      emptyViews: 'No views in the last 14 days.',
    },
    activity: {
      title: 'Latest activity',
      seeAll: 'All activity',
      empty: 'No activity yet.',
      by: 'by {{name}}',
      actions: {
        create: 'Added',
        update: 'Edited',
        delete: 'Deleted',
        change_status: 'Status changed',
        change_price: 'Price changed',
        assign: 'Assigned',
        publish: 'Published',
        sign_in: 'Signed in',
      },
      entities: {
        listing: 'House',
        tour: '360° tour',
        submission: 'Submission',
        lead: 'Lead',
        home_section: 'Home section',
        area: 'Area',
        staff: 'Team member',
        settings: 'Settings',
      },
    },
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
