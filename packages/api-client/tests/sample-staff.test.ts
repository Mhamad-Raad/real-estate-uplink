import {
  type AreaWrite,
  overviewSchema,
  staffListingSchema,
  type ListingWrite,
  type StaffListing,
} from '@uplink/contracts';
import { sampleListingId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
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
  owner: listing.owner,
  featured: listing.featured,
});

describe('sample staff listings', () => {
  it('counts what the Overview shows', async () => {
    const overview = overviewSchema.parse(await fresh().staff.getOverview());
    expect(overview.listings.published).toBe(16);
    expect(overview.leadsPerDay).toHaveLength(14);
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

  it('creates a draft with the next code', async () => {
    const api = fresh();
    const listing = await api.staff.getListing(sampleListingId(1));
    const created = await api.staff.createListing(writeOf(listing));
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
  });
});

describe('sample staff records', () => {
  it('needs a reason to reject a submission', async () => {
    const api = fresh();
    const [submission] = (await api.staff.listSubmissions({ status: 'new' }, {})).items;
    if (!submission) throw new Error('The samples have new submissions.');
    const update = { version: 1, status: 'rejected', assignedTo: null } as const;
    expect(await codeOf(api.staff.updateSubmission(submission.id, update))).toBe(
      'VALIDATION_FAILED',
    );
    const saved = await api.staff.updateSubmission(submission.id, {
      ...update,
      rejectReason: 'Too far.',
    });
    expect(saved).toMatchObject({ status: 'rejected', rejectReason: 'Too far.', version: 2 });
    const reopened = await api.staff.updateSubmission(submission.id, {
      version: 2,
      status: 'contacted',
      assignedTo: null,
    });
    expect(reopened.rejectReason).toBeUndefined();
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
  });

  it('keeps areas in their place', async () => {
    const api = fresh();
    const city = (await api.staff.listAreas()).find(({ kind }) => kind === 'city');
    if (!city) throw new Error('The samples have cities.');
    const area = {
      parentId: city.id,
      kind: 'neighborhood',
      name: { ckb: 'گەڕەکی نوێ' },
      aliases: [],
      centroid: null,
    } satisfies AreaWrite;
    expect((await api.staff.saveArea(null, { area })).version).toBe(1);
    const wrong: AreaWrite = { ...area, kind: 'city' };
    expect(await codeOf(api.staff.saveArea(null, { area: wrong }))).toBe('VALIDATION_FAILED');
  });

  it('keeps an active owner on the team', async () => {
    const api = fresh();
    const [owner] = (await api.staff.listTeam()).filter(({ role }) => role === 'owner');
    if (!owner) throw new Error('The samples have an owner.');
    const demote = api.staff.updateStaff(owner.id, { version: 1, role: 'admin', isActive: true });
    expect(await codeOf(demote)).toBe('VALIDATION_FAILED');
    const invite = { name: 'New Sample', email: 'Aram.Sample@example.com', role: 'agent' } as const;
    expect(await codeOf(api.staff.inviteStaff(invite))).toBe('VALIDATION_FAILED');
  });

  it('moves US prices when the exchange rate changes', async () => {
    const api = fresh();
    const settings = await api.staff.getSettings();
    const { contact, minSupportedVersion, featureFlags } = settings;
    await api.staff.updateSettings({
      contact,
      minSupportedVersion,
      featureFlags,
      usdToIqd: 1_000,
      version: 1,
    });
    const iqd = await api.staff.getListing(sampleListingId(4));
    expect(iqd.priceUsdCents).toBe(43_000_000);
    expect((await api.staff.getSettings()).usdToIqdUpdatedAt).toBe(SAMPLE_EPOCH.toISOString());
  });
});
