import type { dashboardSettings as source } from '../ckb/dashboard-settings.ts';
import type { LocaleMessages } from '../locale-messages.ts';

export const dashboardSettings = {
  dashboardSettings: {
    personal: 'Your preferences',
    company: 'Company settings',
    companyHint: 'What the app shows every customer. Changes go live as soon as they are saved.',
    contact: 'How customers reach us',
    phone: 'Phone number',
    whatsapp: 'WhatsApp number',
    email: 'Email',
    emailInvalid: 'Write a full email address, like name@example.com.',
    versions: 'Oldest app version allowed',
    versionsHint: 'Older apps ask the customer to update first. Write it like 1.4.0.',
    ios: 'iPhone',
    android: 'Android',
    versionInvalid: 'Write three numbers with dots, like 1.4.0.',
    rate: 'Exchange rate',
    usdToIqd: 'Dinars for one US dollar',
    rateHint: 'Used to show and filter prices in both currencies.',
    rateInvalid: 'Write a whole number from {{min}} to {{max}}.',
    lastUpdated: 'Rate last changed {{date}}',
    stale: 'The exchange rate was last changed more than {{days}} days ago. Check today’s rate.',
    save: 'Save the settings',
    saved: 'Settings saved',
    conflict:
      'Someone else saved the settings first. They now show their version; check and save again.',
    failed: 'That did not work. Check your connection and try again.',
    readOnly: 'Only the owner and admins can change these.',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
