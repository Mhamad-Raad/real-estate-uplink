import type { Area } from '@uplink/contracts';
import { normalizeSearchText } from '@uplink/i18n';

/**
 * The areas whose name, in any of the three languages, holds what was typed. Spelling and keyboard
 * differences in Kurdish and Arabic do not hide a match. The city comes first, as the widest choice.
 */
export const matchingAreas = (areas: readonly Area[], query: string): readonly Area[] => {
  const needle = normalizeSearchText(query);
  const ordered = [
    ...areas.filter(({ kind }) => kind === 'city'),
    ...areas.filter(({ kind }) => kind !== 'city'),
  ];
  if (needle === '') return ordered;
  return ordered.filter(({ name }) =>
    [name.ckb, name.ar, name.en].some(
      (text) => text !== undefined && normalizeSearchText(text).includes(needle),
    ),
  );
};
