/** Room names for an imported tour, in English, each one different. */
import { TOUR_LIMITS } from '@uplink/contracts';

type NamedRoom = { readonly id: string; readonly title: string };

const MAX_TITLE_LENGTH = 200;

/** Cuts at whole characters, so an emoji is never left in half. */
const cut = (text: string, length: number) => {
  if (text.length <= length) return text;
  let kept = '';
  for (const character of text) {
    if (kept.length + character.length > length) break;
    kept += character;
  }
  return kept.trim();
};

/**
 * Characters nobody sees: control, direction and other invisible ones, and halves of a letter.
 * Kept are the joiners, which Kurdish spelling (U+200C) and some emoji (U+200D, U+FE0F) need, and
 * white space, which ends as a single space.
 */
const UNSEEN =
  /(?!\s|\u200C|\u200D|\uFE0F)[\p{Cc}\p{Cf}\p{Cs}\p{Default_Ignorable_Code_Point}]|\uFEFF/gu;

/** One line of plain text, without characters nobody sees. */
export const cleanTitle = (title: string) =>
  cut(title.replace(UNSEEN, '').replace(/\s+/g, ' ').trim(), MAX_TITLE_LENGTH);

/** A name to show: short enough, or empty when there is no letter or digit in it to read. */
const nameFrom = (text: string) => {
  const name = cut(cleanTitle(text), TOUR_LIMITS.nameLength);
  return /[\p{L}\p{N}]/u.test(name) ? name : '';
};

/** Titles written as "English / Arabic" keep the English part. A bare number is no name. */
export const englishPart = (title: string) => {
  const [english = ''] = title.split('/');
  const name = nameFrom(english);
  return /^\p{Nd}*$/u.test(name) ? '' : name;
};

/**
 * One name per room, by room id: from `names` when given, otherwise from the title. Names used
 * more than once are numbered in tour order (Bedroom 1, Bedroom 2). Null for a room whose title is
 * no name: someone has to name it.
 */
export const roomNames = (
  rooms: readonly NamedRoom[],
  names: ReadonlyMap<string, string> = new Map(),
): Map<string, string | null> => {
  const base = rooms.map(({ id, title }) => {
    const given = names.get(id);
    return { id, name: given === undefined ? englishPart(title) : nameFrom(given) };
  });
  const totals = new Map<string, number>();
  for (const { name } of base) totals.set(name, (totals.get(name) ?? 0) + 1);
  const taken = new Set(base.map(({ name }) => name));
  const counts = new Map<string, number>();
  const numbered = (name: string) => {
    for (;;) {
      const count = (counts.get(name) ?? 0) + 1;
      counts.set(name, count);
      const ending = ` ${String(count)}`;
      const candidate = `${cut(name, TOUR_LIMITS.nameLength - ending.length)}${ending}`;
      if (taken.has(candidate)) continue;
      taken.add(candidate);
      return candidate;
    }
  };
  return new Map(
    base.map(({ id, name }) => {
      if (name === '') return [id, null];
      return [id, (totals.get(name) ?? 0) > 1 ? numbered(name) : name];
    }),
  );
};
