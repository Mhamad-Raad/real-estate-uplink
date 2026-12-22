import { describe, expect, it } from 'vitest';
import {
  createLeadRequestSchema,
  createSubmissionRequestSchema,
  homeSectionWriteSchema,
  localizeTour,
  staffSubmissionSchema,
  tourSchema,
  updateSubmissionRequestSchema,
} from '../src/index.ts';
import { createSamples } from '../src/samples/index.ts';

const samples = createSamples();

describe('leads', () => {
  const base = { listingCode: 'UPL-0001', locale: 'ckb' } as const;

  it('records a call or WhatsApp tap with no contact details', () => {
    expect(createLeadRequestSchema.safeParse({ ...base, channel: 'call' }).success).toBe(true);
    const withPhone = { ...base, channel: 'whatsapp', phone: '+9647501234567' };
    expect(createLeadRequestSchema.safeParse(withPhone).success).toBe(false);
  });

  it('needs a name, a phone and a time for a call-back', () => {
    const callback = {
      ...base,
      channel: 'callback',
      name: 'Dara',
      phone: '+9647501234567',
      preferredTime: 'evening',
    };
    expect(createLeadRequestSchema.safeParse(callback).success).toBe(true);
    expect(createLeadRequestSchema.safeParse({ ...callback, phone: '0750 123 4567' }).success).toBe(
      false,
    );
    expect(createLeadRequestSchema.safeParse({ ...callback, name: '' }).success).toBe(false);
  });
});

describe('submissions', () => {
  const request = {
    ownerName: 'Dara',
    ownerPhone: '+9647501234567',
    areaId: samples.areas[2]?.id,
    propertyType: 'house',
    deal: 'sale',
    askingPrice: { amount: 20_000_000, currency: 'USD' },
    locale: 'ckb',
    consent: true,
  };

  it('needs the owner to agree', () => {
    expect(createSubmissionRequestSchema.safeParse(request).success).toBe(true);
    expect(createSubmissionRequestSchema.safeParse({ ...request, consent: false }).success).toBe(
      false,
    );
  });

  it('refuses a price of zero and notes that are too long', () => {
    const free = { ...request, askingPrice: { amount: 0, currency: 'USD' } };
    expect(createSubmissionRequestSchema.safeParse(free).success).toBe(false);
    expect(
      createSubmissionRequestSchema.safeParse({ ...request, notes: 'a'.repeat(1001) }).success,
    ).toBe(false);
  });

  it('gives a rejection, and only a rejection, a reason', () => {
    const update = { version: 1, status: 'rejected', assignedTo: null, listingId: null };
    expect(updateSubmissionRequestSchema.safeParse(update).success).toBe(false);
    expect(
      updateSubmissionRequestSchema.safeParse({ ...update, rejectReason: 'Too far.' }).success,
    ).toBe(true);
    const contacted = { ...update, status: 'contacted', rejectReason: 'Too far.' };
    expect(updateSubmissionRequestSchema.safeParse(contacted).success).toBe(false);
  });

  it('points a converted submission at its house', () => {
    const converted = samples.submissions.find(({ status }) => status === 'converted');
    expect(staffSubmissionSchema.safeParse({ ...converted, listingId: null }).success).toBe(false);
    const update = { version: 1, status: 'converted', assignedTo: null, listingId: null };
    expect(updateSubmissionRequestSchema.safeParse(update).success).toBe(false);
    const listingId = samples.listings[0]?.id;
    expect(updateSubmissionRequestSchema.safeParse({ ...update, listingId }).success).toBe(true);
  });
});

describe('home sections', () => {
  const section = {
    type: 'manual',
    layout: 'carousel',
    title: { ckb: 'هەڵبژێردراو' },
    cityId: null,
    itemIds: [samples.listings[0]?.id],
    filter: null,
    maxItems: 8,
    isActive: true,
  };

  it('needs houses for a hand-picked section', () => {
    expect(homeSectionWriteSchema.safeParse(section).success).toBe(true);
    expect(homeSectionWriteSchema.safeParse({ ...section, itemIds: [] }).success).toBe(false);
  });

  it('gives only saved-search sections a filter', () => {
    const hot = { ...section, type: 'hot', itemIds: [] };
    expect(homeSectionWriteSchema.safeParse(hot).success).toBe(true);
    expect(homeSectionWriteSchema.safeParse({ ...hot, filter: { sort: 'hot' } }).success).toBe(
      false,
    );
    const saved = { ...hot, type: 'saved_filter' };
    expect(homeSectionWriteSchema.safeParse(saved).success).toBe(false);
    expect(homeSectionWriteSchema.safeParse({ ...saved, filter: { deal: 'rent' } }).success).toBe(
      true,
    );
  });
});

describe('tours', () => {
  it('gives the viewer names in the customer language, with Kurdish as the fallback', () => {
    const [staffTour] = samples.tours;
    if (!staffTour) throw new Error('The samples have tours.');
    const english = localizeTour(staffTour, 'en');
    expect(tourSchema.safeParse(english).success).toBe(true);
    expect(english.scenes[0]?.name).toBe('Hall');
    const kurdish = localizeTour(
      {
        ...staffTour,
        scenes: staffTour.scenes.map((scene) => ({ ...scene, name: { ckb: scene.name.ckb } })),
      },
      'ar',
    );
    expect(kurdish.scenes[0]?.name).toBe('هۆڵ');
  });
});
