import { normalizeSearchText } from '@uplink/i18n';

/** The words a search looks for, each once, in the one normalised form of search text. */
export const searchWordsOf = (q: string | undefined): string[] =>
  q === undefined ? [] : [...new Set(normalizeSearchText(q).split(' ').filter(Boolean))];
