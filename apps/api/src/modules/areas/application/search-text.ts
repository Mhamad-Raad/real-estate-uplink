import { areaSearchWords } from '@uplink/contracts';
import { normalizeSearchText } from '@uplink/i18n';
import type { AreaFields } from '../domain/area.ts';
import type { StoredAreaFields } from './ports.ts';

/** Every name and other spelling, in the one search form, so any spelling finds the area. */
export const withSearchText = (fields: AreaFields): StoredAreaFields => ({
  ...fields,
  searchText: normalizeSearchText(areaSearchWords(fields)),
});
