import type { StaffLead } from '../lead.ts';
import type { StaffListing } from '../listing/listing-staff.ts';
import type {
  LeadChannel,
  LeadStatus,
  PreferredTime,
  StaffRole,
  SubmissionStatus,
} from '../shared/enums.ts';
import type { Locale } from '../shared/text.ts';
import type { StaffMember } from '../staff.ts';
import type { StaffSubmission } from '../submission.ts';
import { sampleAreaId } from './areas.ts';
import { samplePhoto } from './media.ts';
import { daysBefore, intBetween, pick, sampleId, seededRandom } from './random.ts';

/*
 * Made-up people. Every name says "Sample", every email is on example.com, and every phone number
 * is in the +964 750 000 0xxx range, which no one uses.
 */

const fakePhone = (number: number) => `+9647500000${String(number).padStart(3, '0')}`;

const TEAM: readonly (readonly [string, StaffRole, boolean])[] = [
  ['Aram', 'owner', true],
  ['Lana', 'admin', true],
  ['Karwan', 'agent', false],
  ['Shilan', 'agent', false],
  ['Rebin', 'photographer', false],
  ['Naz', 'viewer', false],
];

export const sampleTeam = (now: Date): StaffMember[] =>
  TEAM.map(([name, role, hasTotp], index) => ({
    id: sampleId(`staff:${name}`),
    name: `${name} Sample`,
    email: `${name.toLowerCase()}.sample@example.com`,
    role,
    isActive: role !== 'viewer',
    hasTotp,
    lastActiveAt: role === 'viewer' ? null : daysBefore(now, index, 2),
    version: 1,
    createdAt: daysBefore(now, 60),
    isSample: true,
  }));

const LEAD_STATUSES: readonly [LeadStatus, ...LeadStatus[]] = [
  'new',
  'new',
  'contacted',
  'visit_booked',
  'negotiating',
  'won',
  'lost',
];
const CHANNELS: readonly [LeadChannel, ...LeadChannel[]] = ['call', 'whatsapp', 'callback'];
const LOCALES: readonly [Locale, ...Locale[]] = ['ckb', 'ckb', 'ar', 'en'];
const TIMES: readonly [PreferredTime, ...PreferredTime[]] = [
  'morning',
  'afternoon',
  'evening',
  'any',
];

const contactFor = (channel: LeadChannel, index: number, random: () => number) =>
  channel === 'callback'
    ? {
        name: `Sample Customer ${String(index + 1)}`,
        phone: fakePhone(300 + index),
        preferredTime: pick(random, TIMES),
      }
    : {};

/** Leads on the houses customers can see, spread over the last two weeks. */
export const sampleLeads = (
  listings: readonly StaffListing[],
  agentIds: readonly [string, ...string[]],
  now: Date,
): StaffLead[] => {
  const random = seededRandom(7);
  const visible = listings.filter((listing) => listing.publishedAt !== null);
  return Array.from({ length: 14 }, (_, index) => {
    const listing = visible[index % visible.length];
    if (!listing) throw new Error('Sample leads need at least one published listing.');
    const channel = pick(random, CHANNELS);
    const status = pick(random, LEAD_STATUSES);
    const createdAt = daysBefore(now, intBetween(random, 0, 13), intBetween(random, 0, 20));
    return {
      id: sampleId(`lead:${String(index)}`),
      listing: { id: listing.id, code: listing.code, title: listing.title },
      channel,
      ...contactFor(channel, index, random),
      locale: pick(random, LOCALES),
      status,
      assignedTo: status === 'new' ? null : pick(random, agentIds),
      ...(status === 'lost' && { notes: 'Sample note: found a cheaper house elsewhere.' }),
      version: 1,
      createdAt,
      updatedAt: createdAt,
      isSample: true,
    };
  });
};

type SubmissionRow = readonly [
  status: SubmissionStatus,
  area: string,
  type: StaffSubmission['propertyType'],
  deal: StaffSubmission['deal'],
  price: StaffSubmission['askingPrice'],
];

const SUBMISSIONS: readonly SubmissionRow[] = [
  ['new', 'sarchnar', 'house', 'sale', { amount: 25_000_000, currency: 'USD' }],
  ['new', 'ankawa', 'apartment', 'rent', { amount: 1_000_000, currency: 'IQD' }],
  ['contacted', 'raparin', 'house', 'sale', { amount: 320_000_000, currency: 'IQD' }],
  ['visit_planned', 'iskan', 'house', 'sale', { amount: 14_000_000, currency: 'USD' }],
  ['rejected', 'bakrajo', 'farm', 'sale', { amount: 900_000_000, currency: 'IQD' }],
  ['converted', 'ashti', 'house', 'sale', { amount: 21_000_000, currency: 'USD' }],
];

/** Houses owners sent from the app, one in each status. The converted one became listing 10. */
export const sampleSubmissions = (
  agentIds: readonly [string, ...string[]],
  convertedListingId: string,
  now: Date,
): StaffSubmission[] =>
  SUBMISSIONS.map(([status, area, propertyType, deal, askingPrice], index) => {
    const reference = `SUB-${String(index + 1).padStart(4, '0')}`;
    const createdAt = daysBefore(now, 12 - index * 2, 3);
    return {
      id: sampleId(`submission:${reference}`),
      reference,
      ownerName: `Sample Seller ${String(index + 1)}`,
      ownerPhone: fakePhone(400 + index),
      areaId: sampleAreaId(area),
      propertyType,
      deal,
      askingPrice,
      ...(propertyType !== 'farm' && { bedrooms: 3 + (index % 2) }),
      sizeM2: 150 + index * 40,
      ...(index % 2 === 0 && {
        notes: 'Sample note: the house is empty and can be visited any day.',
      }),
      locale: index % 3 === 0 ? 'ar' : 'ckb',
      consentAt: createdAt,
      status,
      ...(status === 'rejected' && {
        rejectReason: 'Sample reason: the asking price is far above the market.',
      }),
      listingId: status === 'converted' ? convertedListingId : null,
      assignedTo: status === 'new' ? null : (agentIds[index % agentIds.length] ?? null),
      photos: Array.from({ length: 2 + (index % 3) }, (_, photo) =>
        samplePhoto(reference, photo, index),
      ),
      version: 1,
      createdAt,
      updatedAt: createdAt,
      isSample: true,
    };
  });
