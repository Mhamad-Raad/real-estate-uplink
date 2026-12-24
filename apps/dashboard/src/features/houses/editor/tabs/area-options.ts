import { type Locale, pickText, type StaffArea } from '@uplink/contracts';

/**
 * Cities and neighbourhoods a house can be put in, each neighbourhood with its city, in name
 * order. Archived areas are left out, except `keepId`, the area the house is in now, so the form
 * still shows it.
 */
export const areaOptions = (
  list: readonly StaffArea[],
  locale: Locale,
  keepId: string | undefined,
) => {
  const byId = new Map(list.map((area) => [area.id, area]));
  return list
    .filter(
      ({ kind, id, archivedAt }) =>
        kind !== 'governorate' && (archivedAt === null || id === keepId),
    )
    .map((area) => {
      const parent = area.parentId === null ? undefined : byId.get(area.parentId);
      const name = pickText(area.name, locale);
      return {
        value: area.id,
        label:
          area.kind === 'neighborhood' && parent
            ? `${name} · ${pickText(parent.name, locale)}`
            : name,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, locale));
};
