import type { Area } from '@uplink/contracts';
import { normalizeSearchText } from '@uplink/i18n';

/** Enough to scan at a glance; typing narrows a long list. */
const SHOWN_WITHOUT_TEXT = 12;

/** Neighbourhoods matching the typed text in any language, picked ones first. */
export const matchAreas = (
  areas: readonly Area[],
  text: string,
  picked: readonly string[] = [],
): Area[] => {
  const words = normalizeSearchText(text).split(' ').filter(Boolean);
  const matches = areas.filter(({ kind, name }) => {
    if (kind !== 'neighborhood') return false;
    const haystack = normalizeSearchText([name.ckb, name.ar, name.en].join(' '));
    return words.every((word) => haystack.includes(word));
  });
  const isPicked = (area: Area) => picked.includes(area.id);
  const ordered = [...matches.filter(isPicked), ...matches.filter((area) => !isPicked(area))];
  return words.length > 0 ? ordered : ordered.slice(0, Math.max(SHOWN_WITHOUT_TEXT, picked.length));
};
