import {
  type AreaWrite,
  overviewSchema,
  staffListingSchema,
  type ListingWrite,
  type StaffArea,
  type StaffListing,
} from '@uplink/contracts';
import { sampleAreaId, sampleListingId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { isUplinkApiError } from '../src/index.ts';
import { createSampleApi } from '../src/sample/index.ts';

const fresh = () => createSampleApi({ now: () => SAMPLE_EPOCH });

const codeOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
    return 'resolved';
  } catch (error) {
    return isUplinkApiError(error) ? error.code : 'other';
  }
};

const writeOfArea = ({ parentId, kind, name, aliases, centroid, mapView }: StaffArea) => ({
  parentId,
  kind,
  name,
  aliases,
  centroid,
  mapView,
});

const ownerOf = (listing: StaffListing) => {
  if (listing.owner === undefined) throw new Error('The sample acts as the owner, who sees it.');
  return listing.owner;
};

const key = { idempotencyKey: 'sample-create-key-0001' };

const writeOf = (listing: StaffListing): ListingWrite => ({
  propertyType: listing.propertyType,
  price: listing.price,
  facts: listing.facts,
  features: listing.features,
  areaId: listing.areaId,
  location: listing.location,
  locationPrecision: listing.locationPrecision,
  title: listing.title,
  description: listing.description,
  owner: ownerOf(listing),
  featured: listing.featured,
});

describe('sample staff listings', () => {
  it('counts what the Overview shows', async () => {
    const overview = overviewSchema.parse(await fresh().staff.getOverview());
    expect(overview.listings.published).toBe(16);
    expect(overview.leadsPerDay).toHaveLength(14);
    expect(overview.viewsPerDay.map(({ day }) => day)).toEqual(
      overview.leadsPerDay.map(({ day }) => day),
    );
    expect(overview.viewsPerDay.every(({ count }) => count >= 16 * 15)).toBe(true);
    expect(await fresh().staff.getOverview()).toEqual(overview);
  });

  it('filters houses by deal, type, area and exact code', async () => {
    const api = fresh();
    const rentals = (await api.staff.listListings({ deal: 'rent' }, {})).items;
    expect(rentals.length).toBeGreaterThan(0);
    expect(rentals.every(({ price }) => price.terms.kind === 'rent')).toBe(true);
    const farms = (await api.staff.listListings({ propertyType: 'farm' }, {})).items;
    expect(farms.length).toBeGreaterThan(0);
    expect(farms.every(({ propertyType }) => propertyType === 'farm')).toBe(true);
    const [first] = (await api.staff.listListings({}, {})).items;
    const inArea = (await api.staff.listListings({ areaId: first?.areaId ?? '' }, {})).items;
    expect(inArea.every(({ areaId }) => areaId === first?.areaId)).toBe(true);
    const byCode = await api.staff.listListings({ code: 'UPL-0003' }, {});
    expect(byCode.items.map(({ code }) => code)).toEqual(['UPL-0003']);
    expect((await api.staff.listListings({ code: 'UPL-9999' }, {})).items).toEqual([]);
  });

  it('puts photos in a new order and refuses a missing or stale one', async () => {
    const api = fresh();
    const listing = await api.staff.getListing(sampleListingId(1));
    const ids = listing.photos.map(({ id }) => id).reverse();
    const saved = await api.staff.reorderListingPhotos(listing.id, {
      version: listing.version,
      photoIds: ids,
    });
    expect(saved.photos.map(({ id }) => id)).toEqual(ids);
    expect(saved.version).toBe(listing.version + 1);
    const missing = api.staff.reorderListingPhotos(listing.id, {
      version: saved.version,
      photoIds: ids.slice(1),
    });
    expect(await codeOf(missing)).toBe('VALIDATION_FAILED');
    const stale = api.staff.reorderListingPhotos(listing.id, { version: 1, photoIds: ids });
    expect(await codeOf(stale)).toBe('VERSION_CONFLICT');
  });

  it('sorts houses by price and code both ways', async () => {
    const api = fresh();
    const list = async (by: 'price' | 'code', order: 'asc' | 'desc') =>
      (await api.staff.listListings({ sort: { by, order } }, {})).items;
    const cheapest = (await list('price', 'asc')).map(({ priceUsdCents }) => priceUsdCents);
    expect(cheapest).toEqual([...cheapest].sort((a, b) => a - b));
    const codes = (await list('code', 'desc')).map(({ code }) => code);
    expect(codes).toEqual([...codes].sort().reverse());
  });

  it('finds houses by status, city and text', async () => {
    const api = fresh();
    const drafts = await api.staff.listListings({ status: 'draft' }, {});
    expect(drafts.items.map(({ code }) => code)).toEqual(['UPL-0010']);
    const byCode = await api.staff.listListings({ q: 'upl 0012' }, {});
    expect(byCode.items.map(({ code }) => code)).toEqual(['UPL-0012']);
  });

  it('saves a new version and refuses a stale one', async () => {
    const api = fresh();
    const listing = await api.staff.getListing(sampleListingId(1));
    const title = { ckb: 'ناوی نوێ' };
    const saved = await api.staff.saveListing(listing.id, {
      version: listing.version,
      listing: { ...writeOf(listing), title },
    });
    expect(staffListingSchema.parse(saved)).toMatchObject({ version: 2, title });
    expect(saved.address).toBeUndefined();
    const stale = api.staff.saveListing(listing.id, { version: 1, listing: writeOf(listing) });
    expect(await codeOf(stale)).toBe('VERSION_CONFLICT');
    const [entry] = (await api.staff.listActivity({ entityId: listing.id }, {})).items;
    expect(entry?.action).toBe('update');
  });

  it('refuses our price above the official price with its own code', async () => {
    const api = fresh();
    const listing = await api.staff.getListing(sampleListingId(1));
    const price = { ...listing.price, ours: listing.price.official + 1 };
    const request = { version: listing.version, listing: { ...writeOf(listing), price } };
    expect(await codeOf(api.staff.saveListing(listing.id, request))).toBe('LISTING_PRICE_INVALID');
  });

  it('follows the status machine and the publish rules', async () => {
    const api = fresh();
    const draft = await api.staff.getListing(sampleListingId(10));
    const skip = api.staff.changeListingStatus(draft.id, { version: 1, status: 'published' });
    expect(await codeOf(skip)).toBe('LISTING_STATUS_INVALID');
    const review = await api.staff.changeListingStatus(draft.id, {
      version: 1,
      status: 'in_review',
    });
    // The draft has no owner agreement yet.
    const publish = api.staff.changeListingStatus(draft.id, {
      version: review.version,
      status: 'published',
    });
    expect(await codeOf(publish)).toBe('LISTING_STATUS_INVALID');
  });

  it('dates a sale when it closes', async () => {
    const api = fresh();
    const listing = await api.staff.getListing(sampleListingId(1));
    const sold = await api.staff.changeListingStatus(listing.id, { version: 1, status: 'sold' });
    expect(sold.closedAt).toBe(SAMPLE_EPOCH.toISOString());
    expect(await codeOf(api.public.getListing('UPL-0001'))).toBe('resolved');
  });

  it('keeps a house in an area archived later, but puts no house there anew', async () => {
    const api = fresh();
    const listing = await api.staff.getListing(sampleListingId(1));
    const area = (await api.staff.listAreas({})).find(({ id }) => id === listing.areaId);
    if (area?.kind !== 'neighborhood') throw new Error('Sample house 1 is in a neighbourhood.');
    await api.staff.setAreaArchived(area.id, { version: area.version, archived: true });
    const kept = await api.staff.saveListing(listing.id, {
      version: listing.version,
      listing: writeOf(listing),
    });
    expect(kept.areaId).toBe(area.id);
    expect(await codeOf(api.staff.createListing(writeOf(listing), key))).toBe('VALIDATION_FAILED');
  });

  it('refuses a house in an area that does not exist, as a broken rule', async () => {
    const api = fresh();
    const listing = await api.staff.getListing(sampleListingId(1));
    const missing = { ...writeOf(listing), areaId: '00000000-0000-7000-a000-0000000000ff' };
    const refusal = await api.staff.createListing(missing, key).catch((error: unknown) => error);
    expect(refusal).toMatchObject({ code: 'VALIDATION_FAILED', details: { rule: 'area_missing' } });
  });

  it('refuses to put a house back on the market in an archived area', async () => {
    const api = fresh();
    const reserved = await api.staff.getListing(sampleListingId(6));
    const area = (await api.staff.listAreas({})).find(({ id }) => id === reserved.areaId);
    if (!area) throw new Error('Sample house 6 has an area.');
    await api.staff.setAreaArchived(area.id, { version: area.version, archived: true });
    const publish = api.staff.changeListingStatus(reserved.id, {
      version: reserved.version,
      status: 'published',
    });
    expect(await publish.catch((error: unknown) => error)).toMatchObject({
      code: 'LISTING_STATUS_INVALID',
      details: { missing: ['area_archived'] },
    });
  });

  it('features only a house on the market', async () => {
    const api = fresh();
    const sold = await api.staff.getListing(sampleListingId(8));
    const featured = { until: '2030-01-01T00:00:00.000Z', rank: 4 };
    const refusals = await Promise.all([
      api.staff
        .saveListing(sold.id, { version: sold.version, listing: { ...writeOf(sold), featured } })
        .catch((error: unknown) => error),
      api.staff.createListing({ ...writeOf(sold), featured }, key).catch((error: unknown) => error),
    ]);
    for (const refusal of refusals) {
      expect(refusal).toMatchObject({
        code: 'VALIDATION_FAILED',
        details: { rule: 'featured_not_on_market' },
      });
    }
  });

  it('frees the Featured place when a house leaves the market', async () => {
    const api = fresh();
    const listing = await api.staff.getListing(sampleListingId(1));
    expect(listing.featured).not.toBeNull();
    const sold = await api.staff.changeListingStatus(listing.id, {
      version: listing.version,
      status: 'sold',
    });
    expect(sold.featured).toBeNull();
  });

  it('keeps the deal of a sold house, and the price of an archived one', async () => {
    const api = fresh();
    const sold = await api.staff.getListing(sampleListingId(8));
    const rent = { ...sold.price, terms: { kind: 'rent', period: 'monthly' } } as const;
    const swap = api.staff.saveListing(sold.id, {
      version: sold.version,
      listing: { ...writeOf(sold), price: rent },
    });
    expect(await swap.catch((error: unknown) => error)).toMatchObject({
      code: 'LISTING_PRICE_INVALID',
      details: { problems: ['deal_locked'] },
    });
    const archived = await api.staff.changeListingStatus(sold.id, {
      version: sold.version,
      status: 'archived',
    });
    const cheaper = { ...sold.price, ours: sold.price.ours - 1 };
    const change = api.staff.saveListing(sold.id, {
      version: archived.version,
      listing: { ...writeOf(archived), price: cheaper },
    });
    expect(await change.catch((error: unknown) => error)).toMatchObject({
      code: 'LISTING_PRICE_INVALID',
      details: { problems: ['listing_archived'] },
    });
  });

  it('creates a draft with the next code', async () => {
    const api = fresh();
    const listing = await api.staff.getListing(sampleListingId(1));
    const created = await api.staff.createListing({ ...writeOf(listing), featured: null }, key);
    expect(staffListingSchema.parse(created)).toMatchObject({
      code: 'UPL-0021',
      status: 'draft',
      version: 1,
    });
  });

  it('starts a tour as a draft and saves new versions', async () => {
    const api = fresh();
    const listingId = sampleListingId(3);
    expect(await api.staff.getTour(listingId)).toBeNull();
    const source = await api.staff.getTour(sampleListingId(1));
    if (!source) throw new Error('Listing 1 has a tour.');
    const tour = { startSceneId: source.startSceneId, scenes: source.scenes };
    const draft = await api.staff.saveTour(listingId, { version: 1, tour });
    expect(draft).toMatchObject({ status: 'draft', version: 1, listingId });
    const next = await api.staff.saveTour(listingId, { version: 1, tour });
    expect(next.version).toBe(2);
    expect(await codeOf(api.public.getTour('UPL-0003', 'en'))).toBe('NOT_FOUND');
    const published = await api.staff.changeTourStatus(listingId, {
      version: 2,
      status: 'published',
    });
    expect(published.publishedAt).toBe(SAMPLE_EPOCH.toISOString());
    expect(await codeOf(api.public.getTour('UPL-0003', 'en'))).toBe('resolved');
    const [entry] = (await api.staff.listActivity({ entity: 'tour' }, {})).items;
    expect(entry?.action).toBe('publish');
  });

  it('logs every price field that changed, with its currency', async () => {
    const api = fresh();
    const listing = await api.staff.getListing(sampleListingId(1));
    const price = { ...listing.price, official: listing.price.official + 100 };
    await api.staff.saveListing(listing.id, {
      version: listing.version,
      listing: { ...writeOf(listing), price },
    });
    const [entry] = (await api.staff.listActivity({ entityId: listing.id }, {})).items;
    expect(entry?.action).toBe('change_price');
    expect(entry?.changes.map(({ field }) => field)).toEqual(['official']);
    expect(String(entry?.changes[0]?.after)).toContain(listing.price.currency);
  });
});

describe('sample staff records', () => {
  it('needs a reason to reject a submission', async () => {
    const api = fresh();
    const [submission] = (await api.staff.listSubmissions({ status: 'new' }, {})).items;
    if (!submission) throw new Error('The samples have new submissions.');
    const update = { version: 1, status: 'rejected', assignedTo: null, listingId: null } as const;
    expect(await codeOf(api.staff.updateSubmission(submission.id, update))).toBe(
      'VALIDATION_FAILED',
    );
    const saved = await api.staff.updateSubmission(submission.id, {
      ...update,
      rejectReason: 'Too far.',
    });
    expect(saved).toMatchObject({ status: 'rejected', rejectReason: 'Too far.', version: 2 });
  });

  it('moves a submission only along the shared flow', async () => {
    const api = fresh();
    const [submission] = (await api.staff.listSubmissions({ status: 'new' }, {})).items;
    if (!submission) throw new Error('The samples have new submissions.');
    const move = (version: number, status: 'contacted' | 'visit_planned') =>
      api.staff.updateSubmission(submission.id, {
        version,
        status,
        assignedTo: null,
        listingId: null,
      });
    expect(await codeOf(move(1, 'visit_planned'))).toBe('VALIDATION_FAILED');
    expect((await move(1, 'contacted')).status).toBe('contacted');
    // The same step again changes who has it, not where it is.
    expect((await move(2, 'contacted')).version).toBe(3);
    await api.staff.updateSubmission(submission.id, {
      version: 3,
      status: 'rejected',
      rejectReason: 'Too far.',
      assignedTo: null,
      listingId: null,
    });
    expect(await codeOf(move(4, 'contacted'))).toBe('VALIDATION_FAILED');
  });

  it('converts a submission into the draft house made from it', async () => {
    const api = fresh();
    const [submission] = (await api.staff.listSubmissions({ status: 'visit_planned' }, {})).items;
    if (!submission) throw new Error('The samples have a planned visit.');
    const convert = { version: 1, status: 'converted', assignedTo: null } as const;
    const missing = api.staff.updateSubmission(submission.id, { ...convert, listingId: null });
    expect(await codeOf(missing)).toBe('VALIDATION_FAILED');
    const unknown = api.staff.updateSubmission(submission.id, {
      ...convert,
      listingId: sampleListingId(999),
    });
    expect(await codeOf(unknown)).toBe('NOT_FOUND');
    const listingId = sampleListingId(10);
    const saved = await api.staff.updateSubmission(submission.id, { ...convert, listingId });
    expect(saved).toMatchObject({ status: 'converted', listingId });
  });

  it('assigns work only to active team members', async () => {
    const api = fresh();
    const [lead] = (await api.staff.listLeads({ status: 'new' }, {})).items;
    const inactive = (await api.staff.listTeam()).find(({ isActive }) => !isActive);
    if (!lead || !inactive) throw new Error('The samples have new leads and an inactive member.');
    const update = { version: 1, status: 'contacted', notes: null } as const;
    const toInactive = api.staff.updateLead(lead.id, { ...update, assignedTo: inactive.id });
    expect(await codeOf(toInactive)).toBe('VALIDATION_FAILED');
  });

  it('still moves work whose assignee was switched off', async () => {
    const api = fresh();
    const team = await api.staff.listTeam();
    const agents = new Set(team.filter(({ role }) => role === 'agent').map(({ id }) => id));
    const leads = (await api.staff.listLeads({}, {})).items;
    const lead = leads.find(({ assignedTo }) => assignedTo !== null && agents.has(assignedTo));
    const member = team.find(({ id }) => id === lead?.assignedTo);
    if (!lead || !member) throw new Error('The samples have an assigned lead.');
    await api.staff.updateStaff(member.id, {
      version: member.version,
      role: member.role,
      isActive: false,
    });
    const moved = await api.staff.updateLead(lead.id, {
      version: lead.version,
      status: 'won',
      assignedTo: lead.assignedTo,
      notes: null,
    });
    expect(moved).toMatchObject({ status: 'won', assignedTo: member.id });
  });

  it('keeps lead notes unless they are cleared', async () => {
    const api = fresh();
    const lead = (await api.staff.listLeads({}, { limit: 50 })).items.find(({ notes }) => notes);
    if (!lead?.notes) throw new Error('The samples have a lead with notes.');
    const { version, status, assignedTo, notes } = lead;
    const kept = await api.staff.updateLead(lead.id, { version, status, assignedTo, notes });
    expect(kept.notes).toBe(notes);
    const cleared = await api.staff.updateLead(lead.id, {
      version: kept.version,
      status,
      assignedTo,
      notes: null,
    });
    expect(cleared.notes).toBeUndefined();
  });

  it('assigns a lead and records it', async () => {
    const api = fresh();
    const [lead] = (await api.staff.listLeads({ status: 'new' }, {})).items;
    const [agent] = (await api.staff.listTeam()).filter(({ role }) => role === 'agent');
    if (!lead || !agent) throw new Error('The samples have new leads and agents.');
    const saved = await api.staff.updateLead(lead.id, {
      version: 1,
      status: 'contacted',
      assignedTo: agent.id,
      notes: null,
    });
    expect(saved.assignedTo).toBe(agent.id);
    const [entry] = (await api.staff.listActivity({ entity: 'lead' }, {})).items;
    expect(entry).toMatchObject({ action: 'assign', entityId: lead.id });
  });

  it('reorders every home section, and only every one', async () => {
    const api = fresh();
    const sections = await api.staff.listHomeSections();
    const ids = sections.map(({ id }) => id).reverse();
    const reordered = await api.staff.reorderHomeSections({ ids });
    expect(reordered.map(({ id }) => id)).toEqual(ids);
    expect(await codeOf(api.staff.reorderHomeSections({ ids: ids.slice(1) }))).toBe(
      'VALIDATION_FAILED',
    );
    const log = await api.staff.listActivity({ entity: 'home_section' }, {});
    expect(log.items.length).toBeGreaterThan(0);
  });

  it('keeps areas in their place', async () => {
    const api = fresh();
    const city = (await api.staff.listAreas({})).find(({ kind }) => kind === 'city');
    if (!city) throw new Error('The samples have cities.');
    const area = {
      parentId: city.id,
      kind: 'neighborhood',
      name: { ckb: 'گەڕەکی نوێ' },
      aliases: [],
      centroid: null,
      mapView: null,
    } satisfies AreaWrite;
    expect((await api.staff.createArea({ area })).version).toBe(1);
    const wrong: AreaWrite = { ...area, kind: 'city' };
    expect(await codeOf(api.staff.createArea({ area: wrong }))).toBe('VALIDATION_FAILED');
    const own = api.staff.updateArea(city.id, {
      version: city.version,
      area: { ...area, parentId: city.id },
    });
    expect(await codeOf(own)).toBe('VALIDATION_FAILED');
    const zoom = { zoom: 12, bounds: { west: 45, south: 35, east: 46, north: 36 } };
    const mapped = api.staff.createArea({ area: { ...area, mapView: zoom } });
    expect(await codeOf(mapped)).toBe('VALIDATION_FAILED');
  });

  it('archives an area only once nothing active is inside it', async () => {
    const api = fresh();
    const areas = await api.staff.listAreas({ cityId: sampleAreaId('erbil') });
    const city = areas.find(({ kind }) => kind === 'city');
    const ankawa = areas.find(({ id }) => id === sampleAreaId('ankawa'));
    if (!city || !ankawa) throw new Error('The samples have Erbil and Ankawa.');
    expect(areas.every(({ kind }) => kind !== 'governorate')).toBe(true);
    const busy = api.staff.setAreaArchived(city.id, { version: city.version, archived: true });
    expect(await codeOf(busy)).toBe('VALIDATION_FAILED');
    const archived = await api.staff.setAreaArchived(ankawa.id, { version: 1, archived: true });
    expect(archived.archivedAt).toBe(SAMPLE_EPOCH.toISOString());
    const shown = await api.public.listAreas(city.id);
    expect(shown.some(({ id }) => id === ankawa.id)).toBe(false);
    const back = await api.staff.setAreaArchived(ankawa.id, { version: 2, archived: false });
    expect(back.archivedAt).toBeNull();
    const stale = api.staff.setAreaArchived(ankawa.id, { version: 2, archived: true });
    expect(await codeOf(stale)).toBe('VERSION_CONFLICT');
  });

  it('puts houses in a city, never straight in a governorate', async () => {
    const api = fresh();
    const governorate = (await api.staff.listAreas({})).find(({ kind }) => kind === 'governorate');
    const listing = await api.staff.getListing(sampleListingId(1));
    if (!governorate) throw new Error('The samples have governorates.');
    const request = {
      version: listing.version,
      listing: { ...writeOf(listing), areaId: governorate.id },
    };
    expect(await codeOf(api.staff.saveListing(listing.id, request))).toBe('VALIDATION_FAILED');
  });

  it('keeps an active owner on the team', async () => {
    const api = fresh();
    const [owner] = (await api.staff.listTeam()).filter(({ role }) => role === 'owner');
    if (!owner) throw new Error('The samples have an owner.');
    const demote = api.staff.updateStaff(owner.id, { version: 1, role: 'admin', isActive: true });
    expect(await codeOf(demote)).toBe('VALIDATION_FAILED');
    const [agent] = (await api.staff.listTeam()).filter(({ role }) => role === 'agent');
    if (!agent) throw new Error('The samples have agents.');
    await api.staff.updateStaff(agent.id, { version: 1, role: 'agent', isActive: false });
    const [entry] = (await api.staff.listActivity({ entity: 'staff' }, {})).items;
    expect(entry?.changes).toEqual([{ field: 'isActive', before: true, after: false }]);
    const invite = { name: 'New Sample', email: 'Aram.Sample@example.com', role: 'agent' } as const;
    expect(await codeOf(api.staff.inviteStaff(invite))).toBe('VALIDATION_FAILED');
    expect(await codeOf(api.staff.sendPasswordLink(agent.id))).toBe('STAFF_CHANGE_NOT_ALLOWED');
    expect(await codeOf(api.staff.sendPasswordLink(owner.id))).toBe('STAFF_CHANGE_NOT_ALLOWED');
    expect(await codeOf(api.staff.sendPasswordLink('nobody'))).toBe('NOT_FOUND');
  });

  it('keeps a city on offer ready, and an archived area may stay in its archived parent', async () => {
    const api = fresh();
    const areas = await api.staff.listAreas({ cityId: sampleAreaId('erbil') });
    const city = areas.find(({ kind }) => kind === 'city');
    const ankawa = areas.find(({ id }) => id === sampleAreaId('ankawa'));
    if (!city || !ankawa) throw new Error('The samples have Erbil and Ankawa.');
    const { version } = city;
    const cityWrite = writeOfArea(city);
    const unmapped = api.staff.updateArea(city.id, {
      version,
      area: { ...cityWrite, mapView: null },
    });
    expect(await codeOf(unmapped)).toBe('VALIDATION_FAILED');
    const town = await api.staff.createArea({
      area: { ...cityWrite, name: { ckb: 'شارۆچکە' } },
    });
    const { id: townId } = town;
    const inTown = await api.staff.createArea({
      area: { ...writeOfArea(ankawa), parentId: townId },
    });
    await api.staff.setAreaArchived(inTown.id, { version: 1, archived: true });
    await api.staff.setAreaArchived(townId, { version: 1, archived: true });
    const renamed = await api.staff.updateArea(inTown.id, {
      version: 2,
      area: { ...writeOfArea(inTown), name: { ckb: 'ناوی نوێ' } },
    });
    expect(renamed.version).toBe(3);
  });

  it('changes nothing when an area is already archived or back, and checks the version first', async () => {
    const api = fresh();
    const id = sampleAreaId('ankawa');
    const same = await api.staff.setAreaArchived(id, { version: 1, archived: false });
    expect(same.version).toBe(1);
    expect((await api.staff.listActivity({ entity: 'area' }, {})).items).toEqual([]);
    const city = sampleAreaId('erbil');
    const stale = api.staff.setAreaArchived(city, { version: 9, archived: true });
    expect(await codeOf(stale)).toBe('VERSION_CONFLICT');
  });

  it('saves settings that did not change as they are', async () => {
    const api = fresh();
    const settings = await api.staff.getSettings();
    const { contact, minSupportedVersion, featureFlags, cityIds, usdToIqd, version } = settings;
    const request = { contact, minSupportedVersion, featureFlags, cityIds, usdToIqd, version };
    const logged = (await api.staff.listActivity({ entity: 'settings' }, {})).items.length;
    expect(await api.staff.updateSettings(request)).toEqual(settings);
    expect((await api.staff.listActivity({ entity: 'settings' }, {})).items).toHaveLength(logged);
    const neighbourhood = sampleAreaId('ankawa');
    const notReady = api.staff.updateSettings({ ...request, cityIds: [...cityIds, neighbourhood] });
    expect(await codeOf(notReady)).toBe('VALIDATION_FAILED');
  });

  it('moves US prices when the exchange rate changes', async () => {
    const api = fresh();
    const settings = await api.staff.getSettings();
    const { contact, minSupportedVersion, featureFlags, cityIds } = settings;
    await api.staff.updateSettings({
      contact,
      minSupportedVersion,
      featureFlags,
      cityIds,
      usdToIqd: 1_000,
      version: 1,
    });
    const iqd = await api.staff.getListing(sampleListingId(4));
    expect(iqd.priceUsdCents).toBe(43_000_000);
    expect((await api.staff.getSettings()).usdToIqdUpdatedAt).toBe(SAMPLE_EPOCH.toISOString());
  });
});
