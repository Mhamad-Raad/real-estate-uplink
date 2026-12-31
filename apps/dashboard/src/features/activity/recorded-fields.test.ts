import { createSampleApi } from '@uplink/api-client/sample';
import { PAGE_LIMIT, updateSettingsRequestSchema } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { isKnownField } from './change-words';

const ALL = { limit: PAGE_LIMIT.max };
const DAY_MS = 86_400_000;

type Staff = ReturnType<typeof createSampleApi>['staff'];

const must = <Item>(item: Item | undefined): Item => {
  if (item === undefined) throw new Error('The samples have one of each.');
  return item;
};

const changeInbox = async (staff: Staff, assignedTo: string) => {
  const lead = must((await staff.listLeads({ status: 'new' }, ALL)).items[0]);
  await staff.updateLead(lead.id, {
    version: lead.version,
    status: 'contacted',
    assignedTo,
    notes: 'Call after six',
  });
  const submission = must((await staff.listSubmissions({ status: 'new' }, ALL)).items[0]);
  await staff.updateSubmission(submission.id, {
    version: submission.version,
    status: 'contacted',
    assignedTo,
    listingId: null,
  });
  const visited = must((await staff.listSubmissions({ status: 'visit_planned' }, ALL)).items[0]);
  await staff.updateSubmission(visited.id, {
    version: visited.version,
    status: 'converted',
    assignedTo,
    listingId: must((await staff.listListings({}, ALL)).items[0]).id,
  });
};

const changeHouse = async (staff: Staff) => {
  const { items } = await staff.listListings({ status: 'published' }, ALL);
  const house = must(
    items.find(
      ({ photos, tourId, featured }) => photos.length > 1 && tourId !== null && featured === null,
    ),
  );
  const { id, price } = house;
  const { version } = await staff.reorderListingPhotos(id, {
    version: house.version,
    photoIds: house.photos.map((photo) => photo.id).toReversed(),
  });
  const priced = await staff.setListingPrices(id, {
    version,
    price: { ...price, official: price.official + 200, ours: price.ours + 100 },
  });
  const until = new Date(Date.now() + DAY_MS).toISOString();
  const featured = await staff.featureListing(id, {
    version: priced.version,
    featured: { until, rank: 1 },
  });
  await staff.changeListingStatus(id, { version: featured.version, status: 'reserved' });
  const tour = await staff.getTour(id);
  if (tour === null) throw new Error('This house has a tour.');
  const status = tour.status === 'draft' ? 'published' : 'draft';
  await staff.changeTourStatus(id, { version: tour.version, status });
};

const changeOffice = async (staff: Staff) => {
  const agent = must((await staff.listTeam()).find(({ role }) => role === 'agent'));
  await staff.updateStaff(agent.id, { version: agent.version, role: 'admin', isActive: false });
  const areas = await staff.listAreas({});
  const area = must(areas.find(({ kind }) => kind === 'neighborhood'));
  await staff.setAreaArchived(area.id, { version: area.version, archived: true });
  const sections = await staff.listHomeSections();
  await staff.reorderHomeSections({ ids: sections.map(({ id }) => id).toReversed() });
  const { contact, minSupportedVersion, usdToIqd, featureFlags, cityIds, version } =
    await staff.getSettings();
  const settings = { contact, minSupportedVersion, featureFlags, cityIds, version };
  await staff.updateSettings(
    updateSettingsRequestSchema.parse({ ...settings, usdToIqd: usdToIqd + 5 }),
  );
};

describe('the fields the sample API records', () => {
  it('all have a name in plain words', async () => {
    const { staff } = createSampleApi();
    const owner = must((await staff.listTeam()).find(({ role }) => role === 'owner'));
    await changeInbox(staff, owner.id);
    await changeHouse(staff);
    await changeOffice(staff);
    const { items } = await staff.listActivity({}, ALL);
    const fields = [
      ...new Set(items.flatMap(({ changes }) => changes.map(({ field }) => field))),
    ].toSorted();
    // Every field a write above changes, so the check below cannot pass on an empty log.
    expect(fields).toEqual(
      [
        'archived',
        'assignedTo',
        'featured',
        'isActive',
        'listingId',
        'notes',
        'official',
        'ours',
        'photos',
        'role',
        'sortOrder',
        'status',
        'usdToIqd',
      ].toSorted(),
    );
    expect(fields.filter((field) => !isKnownField(field))).toEqual([]);
  });
});
