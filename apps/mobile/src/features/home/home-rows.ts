import type { Home, ListingCard } from '@uplink/contracts';

type Section = Home['sections'][number];

/** Home as one virtualized list: rows for section titles, the two carousels and each card. */
export type HomeRow =
  | { readonly kind: 'title'; readonly key: string; readonly section: Section }
  | { readonly kind: 'carousel'; readonly key: string; readonly section: Section }
  | { readonly kind: 'ranked'; readonly key: string; readonly section: Section }
  | { readonly kind: 'card'; readonly key: string; readonly card: ListingCard };

const sectionRows = (section: Section): HomeRow[] => {
  const title: HomeRow = { kind: 'title', key: `${section.id}-title`, section };
  switch (section.layout) {
    case 'carousel':
      return [title, { kind: 'carousel', key: section.id, section }];
    case 'ranked_row':
      return [title, { kind: 'ranked', key: section.id, section }];
    case 'list':
      return [
        title,
        ...section.items.map((card) => ({
          kind: 'card' as const,
          key: `${section.id}-${card.id}`,
          card,
        })),
      ];
  }
};

/** Sections in the order staff set them; an empty one is left out. */
export const homeRows = (home: Home): HomeRow[] =>
  home.sections.filter(({ items }) => items.length > 0).flatMap(sectionRows);
