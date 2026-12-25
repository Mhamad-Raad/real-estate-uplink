/** Room names for an imported tour, in English, each one different. */

type NamedRoom = { readonly id: string; readonly title: string };

/** Titles written as "English / Arabic" keep the English part. A bare number is no name. */
export const englishPart = (title: string) => {
  const [english = ''] = title.split('/');
  const name = english.replace(/\s+/g, ' ').trim();
  return /^\d*$/.test(name) ? '' : name;
};

/**
 * One name per room: from `names` (room id to name) when given, otherwise from the title. Names
 * used more than once are numbered in tour order (Bedroom 1, Bedroom 2). Every room needs a name.
 */
export const roomNames = (
  rooms: readonly NamedRoom[],
  names: Readonly<Record<string, string>> = {},
): Map<string, string> => {
  const base = rooms.map(({ id, title }) => {
    const name = (names[id] ?? englishPart(title)).trim();
    if (name === '') throw new Error(`Room ${id} has no name. Give one with --names.`);
    return { id, name };
  });
  const totals = new Map<string, number>();
  for (const { name } of base) totals.set(name, (totals.get(name) ?? 0) + 1);
  const seen = new Map<string, number>();
  return new Map(
    base.map(({ id, name }) => {
      if ((totals.get(name) ?? 0) < 2) return [id, name];
      const count = (seen.get(name) ?? 0) + 1;
      seen.set(name, count);
      return [id, `${name} ${String(count)}`];
    }),
  );
};
