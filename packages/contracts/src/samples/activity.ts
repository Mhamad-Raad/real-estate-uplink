import type { StaffHomeSection } from '../home.ts';
import type { StaffLead } from '../lead.ts';
import type { StaffListing } from '../listing/listing-staff.ts';
import type { StaffSettings } from '../settings.ts';
import type { ActivityEntry, StaffMember } from '../staff.ts';
import { sampleId } from './random.ts';

type Actor = Pick<StaffMember, 'id' | 'name'>;

const entry = (
  index: number,
  actor: Actor,
  rest: Omit<ActivityEntry, 'id' | 'actor' | 'isSample'>,
): ActivityEntry => ({
  id: sampleId(`activity:${String(index)}`),
  actor: { id: actor.id, name: actor.name },
  ...rest,
  isSample: true,
});

const priceChanges = (listing: StaffListing | undefined, actor: Actor): ActivityEntry[] =>
  listing
    ? [
        entry(20, actor, {
          action: 'change_price',
          entity: 'listing',
          entityId: listing.id,
          entityLabel: listing.code,
          changes: [
            // Money is logged as "<smallest unit> <currency>", as the sample adapter logs it.
            {
              field: 'ours',
              before: `${String(listing.price.ours + 500_000)} ${listing.price.currency}`,
              after: `${String(listing.price.ours)} ${listing.price.currency}`,
            },
          ],
          at: listing.updatedAt,
        }),
      ]
    : [];

const assignments = (leads: readonly StaffLead[], actor: Actor): ActivityEntry[] =>
  leads
    .filter((lead) => lead.assignedTo !== null)
    .slice(0, 4)
    .map((lead, index) =>
      entry(30 + index, actor, {
        action: 'assign',
        entity: 'lead',
        entityId: lead.id,
        entityLabel: lead.listing.code,
        changes: [{ field: 'assignedTo', before: null, after: lead.assignedTo }],
        at: lead.updatedAt,
      }),
    );

type ActivitySources = {
  readonly listings: readonly StaffListing[];
  readonly leads: readonly StaffLead[];
  readonly team: readonly [StaffMember, ...StaffMember[]];
};

/** A short history: houses published, a price lowered, leads assigned, the rate updated. */
export const sampleActivity = (
  { listings, leads, team }: ActivitySources,
  settings: StaffSettings,
): ActivityEntry[] => {
  const [owner] = team;
  const agent = team[2] ?? owner;
  const published = listings.filter((listing) => listing.publishedAt !== null);
  const publications = published.slice(0, 8).map((listing, index) =>
    entry(index, index % 2 === 0 ? owner : agent, {
      action: 'publish',
      entity: 'listing',
      entityId: listing.id,
      entityLabel: listing.code,
      changes: [{ field: 'status', before: 'in_review', after: 'published' }],
      at: listing.publishedAt ?? listing.updatedAt,
    }),
  );
  const rate = entry(40, owner, {
    action: 'update',
    entity: 'settings',
    entityId: sampleId('settings'),
    entityLabel: 'Settings',
    changes: [{ field: 'usdToIqd', before: 1_480, after: settings.usdToIqd }],
    at: settings.usdToIqdUpdatedAt,
  });
  return [
    ...publications,
    ...priceChanges(published[0], agent),
    ...assignments(leads, owner),
    rate,
  ].sort((a, b) => b.at.localeCompare(a.at));
};

/** Featured, hot and latest for every city, plus a saved search for houses with a garden. */
export const sampleHomeSections = (updatedAt: string): StaffHomeSection[] => {
  const section = (
    key: string,
    sortOrder: number,
    rest: Pick<StaffHomeSection, 'type' | 'layout' | 'title' | 'filter' | 'maxItems'>,
  ): StaffHomeSection => ({
    id: sampleId(`section:${key}`),
    cityId: null,
    itemIds: [],
    isActive: true,
    sortOrder,
    version: 1,
    updatedAt,
    ...rest,
  });
  return [
    section('featured', 0, {
      type: 'featured',
      layout: 'carousel',
      title: { ckb: 'هەڵبژێردراو', ar: 'مختارة', en: 'Featured' },
      filter: null,
      maxItems: 8,
    }),
    section('hot', 1, {
      type: 'hot',
      layout: 'ranked_row',
      title: { ckb: 'گەرمترین', ar: 'الأكثر طلباً', en: 'Hot right now' },
      filter: null,
      maxItems: 10,
    }),
    section('garden', 2, {
      type: 'saved_filter',
      layout: 'ranked_row',
      title: { ckb: 'خانوو بە باخچەوە', ar: 'بيوت مع حديقة', en: 'Houses with a garden' },
      filter: { features: ['garden'], sort: 'newest' },
      maxItems: 10,
    }),
    section('latest', 3, {
      type: 'latest',
      layout: 'list',
      title: { ckb: 'نوێترین', ar: 'الأحدث', en: 'Latest' },
      filter: null,
      maxItems: 20,
    }),
  ];
};
