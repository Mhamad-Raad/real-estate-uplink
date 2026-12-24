import type { DashboardWords } from '@uplink/i18n/messages';

declare module 'i18next' {
  // i18next reads its types from this interface, so it cannot be a type alias.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: DashboardWords };
  }
}
