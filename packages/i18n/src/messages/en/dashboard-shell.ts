import type { LocaleMessages } from '../locale-messages.ts';
import type { dashboardShell as source } from '../ckb/dashboard-shell.ts';

export const dashboardShell = {
  dashboard: {
    skipToContent: 'Skip to content',
    notifications: 'Notifications',
    leaveWarning: 'Leave without saving your changes?',
    sampleNote: 'Sample data: made up, and nothing you change here is saved.',
    sampleToursNote:
      'The houses here are real, but their tours are sample data: nothing you change in a tour is saved.',
    nav: {
      label: 'Sections',
      open: 'Open sections',
      houses: 'Houses',
      tours: '360° tours',
      submissions: 'Submitted houses',
      leads: 'Leads',
      settings: 'Settings',
      overview: 'Overview',
      homeSections: 'Home sections',
      areas: 'Areas',
      team: 'Team',
      activity: 'Activity log',
    },
    account: {
      label: 'Your account',
      staff: 'Staff',
      signOut: 'Sign out',
      signOutFailed: 'Could not sign out. Check the connection and try again.',
      ended: 'Your session ended. Copy what you typed, then reload the page to sign in again.',
      changed:
        'Someone else signed in here, or your role changed. Copy what you typed, then reload the page.',
    },
    soon: { title: 'This part is coming soon', body: 'We build it in the next step.' },
    notFound: {
      title: 'This page does not exist',
      body: 'The link is wrong or the page was removed.',
      home: 'Go to houses',
    },
    table: { code: 'Code', house: 'House', area: 'Area', status: 'Status', price: 'Price' },
    form: {
      title: 'House title',
      titleHint: 'Short and clear, like "New house with a garden".',
      notes: 'Internal notes',
      type: 'Type',
      choose: 'Choose',
      published: 'Published',
    },
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
