// The package's own checks see every word; each app declares only the words it uses.
import type { AllWords } from './messages/index.ts';

declare module 'i18next' {
  // i18next reads its types from this interface, so it cannot be a type alias.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: AllWords };
  }
}
