import {
  type AssignPhotographerRequest,
  type HousePhotographer,
  type StaffListing,
  type StaffMember,
  assignPhotographerRequestSchema,
} from '@uplink/contracts';
import type { StaffApi } from '../port.ts';
import {
  editsHouses,
  ensureEditsHouses,
  ensureSeesHouse,
  shownListing,
} from './staff-listing-view.ts';
import { stamped } from './staff-listing-prices.ts';
import {
  type SampleStore,
  answer,
  checkVersion,
  parseInput,
  record,
  sampleError,
} from './store.ts';

type Find = (store: SampleStore, id: string) => StaffListing;
type Replace = (store: SampleStore, listing: StaffListing) => StaffListing;

const canTakeHouses = ({ role, isActive }: StaffMember) => role === 'photographer' && isActive;

const choiceOf = (member: StaffMember): HousePhotographer => ({
  id: member.id,
  name: member.name,
  isAvailable: canTakeHouses(member),
});

const photographerWrite =
  (find: Find, replace: Replace) =>
  (store: SampleStore, id: string, request: AssignPhotographerRequest): StaffListing => {
    const { version, photographerId } = parseInput(assignPhotographerRequestSchema, request);
    const current = find(store, id);
    checkVersion(current, version);
    if (photographerId === current.photographerId) return current;
    const member = store.state.team.find((one) => one.id === photographerId);
    if (photographerId !== null && (member === undefined || !canTakeHouses(member))) {
      throw sampleError('VALIDATION_FAILED', 'Pick an active photographer.', {
        rule: 'photographer_unavailable',
      });
    }
    const saved = stamped(store, current, { ...current, photographerId });
    record(store, {
      action: 'assign',
      entity: 'listing',
      entityId: id,
      entityLabel: saved.code,
      changes: [{ field: 'assignedTo', before: current.photographerId, after: photographerId }],
    });
    return replace(store, saved);
  };

/** Who the house can go to, for those who assign, and the one it has for everyone who sees it. */
const photographersOf = (
  store: SampleStore,
  { photographerId }: StaffListing,
): HousePhotographer[] => {
  const offered = editsHouses(store) ? store.state.team.filter(canTakeHouses) : [];
  const own = store.state.team.filter(
    ({ id }) => id === photographerId && !offered.some((one) => one.id === id),
  );
  const byName = [...offered].sort((a, b) => a.name.localeCompare(b.name));
  return [...own, ...byName].map(choiceOf);
};

/** Giving houses to photographers, given how the sample API finds and replaces a house. */
export const samplePhotographerApi = (find: Find, replace: Replace) => {
  const assign = photographerWrite(find, replace);
  return (store: SampleStore): Pick<StaffApi, 'assignPhotographer' | 'listHousePhotographers'> => ({
    assignPhotographer: (id, request, options) =>
      answer(store, options, () => {
        ensureEditsHouses(store);
        return shownListing(store, assign(store, id, request));
      }),
    listHousePhotographers: (id, options) =>
      answer(store, options, () => {
        const listing = find(store, id);
        ensureSeesHouse(store, listing);
        return photographersOf(store, listing);
      }),
  });
};
