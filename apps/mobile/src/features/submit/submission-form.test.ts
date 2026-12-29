import { sampleAreaId } from '@uplink/contracts/samples';
import { EMPTY_DRAFT, hasDraftData, type SubmissionDraft } from './draft';
import {
  firstStepWithProblems,
  parseWholeNumber,
  problemsOf,
  stepProblems,
  toRequest,
} from './submission-form';
import { sendErrorOf } from '@/lib/send-error';
import { UplinkApiError } from '@uplink/api-client';

const sarchnar = sampleAreaId('sarchnar');

const complete: SubmissionDraft = {
  ...EMPTY_DRAFT,
  ownerName: '  Hama Karim ',
  ownerPhone: '٠٧٥٠ ١٢٣ ٤٥٦٧',
  cityId: sampleAreaId('slemani'),
  areaId: sarchnar,
  propertyType: 'house',
  deal: 'sale',
  bedrooms: '4',
  sizeM2: '250',
  price: '120,000',
  currency: 'USD',
  notes: '  Second floor  ',
  consent: true,
};

describe('parseWholeNumber', () => {
  it('reads every digit set and the usual grouping', () => {
    expect(parseWholeNumber('120,000')).toBe(120_000);
    expect(parseWholeNumber('١٥٠٬٠٠٠٬٠٠٠')).toBe(150_000_000);
    expect(parseWholeNumber('۲۵۰')).toBe(250);
    expect(parseWholeNumber(' 1 500 ')).toBe(1500);
  });

  it('is null when blank and not a number for anything else', () => {
    expect(parseWholeNumber('  ')).toBeNull();
    expect(parseWholeNumber('12.5')).toBeNaN();
    expect(parseWholeNumber('-4')).toBeNaN();
    expect(parseWholeNumber('abc')).toBeNaN();
    expect(parseWholeNumber('1'.repeat(16))).toBeNaN();
  });
});

describe('toRequest', () => {
  it('turns the draft into the contract request', () => {
    expect(toRequest(complete, 'ckb')).toEqual({
      ownerName: 'Hama Karim',
      ownerPhone: '+9647501234567',
      areaId: sarchnar,
      propertyType: 'house',
      deal: 'sale',
      askingPrice: { amount: 12_000_000, currency: 'USD' },
      bedrooms: 4,
      sizeM2: 250,
      notes: 'Second floor',
      locale: 'ckb',
      consent: true,
    });
  });

  it('keeps dinars whole and leaves out empty optional fields', () => {
    const request = toRequest(
      { ...complete, currency: 'IQD', price: '150000000', bedrooms: '', sizeM2: '', notes: ' ' },
      'ar',
    );
    expect(request).toEqual(
      expect.objectContaining({ askingPrice: { amount: 150_000_000, currency: 'IQD' } }),
    );
    expect(request).not.toHaveProperty('bedrooms');
    expect(request).not.toHaveProperty('sizeM2');
    expect(request).not.toHaveProperty('notes');
  });

  it('drops bedrooms for a farm', () => {
    expect(toRequest({ ...complete, propertyType: 'farm' }, 'en')).not.toHaveProperty('bedrooms');
  });

  it('cleans pasted direction marks and line ends instead of refusing them', () => {
    const pasted = {
      ...complete,
      ownerName: '\u202bهەمە کەریم\u202c',
      price: '\u200f120,000',
      notes: 'Floor 2\r\nNear the park',
    };
    expect(toRequest(pasted, 'ckb')).toEqual(
      expect.objectContaining({
        ownerName: 'هەمە کەریم',
        askingPrice: { amount: 12_000_000, currency: 'USD' },
        notes: 'Floor 2\nNear the park',
      }),
    );
  });

  it('is null until the consent is given', () => {
    expect(toRequest({ ...complete, consent: false }, 'en')).toBeNull();
  });
});

describe('step checks', () => {
  it('finds every missing field of an empty form, step by step', () => {
    expect([...stepProblems('owner', EMPTY_DRAFT, 'ckb')]).toEqual(['ownerName', 'ownerPhone']);
    expect([...stepProblems('house', EMPTY_DRAFT, 'ckb')]).toEqual([
      'areaId',
      'propertyType',
      'deal',
    ]);
    expect([...stepProblems('price', EMPTY_DRAFT, 'ckb')]).toEqual(['askingPrice']);
    expect([...stepProblems('finish', EMPTY_DRAFT, 'ckb')]).toEqual(['consent']);
    expect(firstStepWithProblems(EMPTY_DRAFT, 'ckb')).toBe('owner');
  });

  it('refuses numbers outside the contract limits', () => {
    const wrong = { ...complete, bedrooms: '31', sizeM2: '5', price: '0', ownerPhone: '12345' };
    expect(problemsOf(wrong, 'en')).toEqual(
      new Set(['ownerPhone', 'bedrooms', 'sizeM2', 'askingPrice']),
    );
    expect(firstStepWithProblems({ ...complete, price: '1.5' }, 'en')).toBe('price');
  });

  it('passes a complete form', () => {
    expect(problemsOf(complete, 'en').size).toBe(0);
    expect(firstStepWithProblems(complete, 'en')).toBeNull();
  });
});

describe('hasDraftData', () => {
  it('is false only for an untouched form', () => {
    expect(hasDraftData(EMPTY_DRAFT)).toBe(false);
    expect(hasDraftData({ ...EMPTY_DRAFT, ownerName: ' ' })).toBe(false);
    expect(hasDraftData({ ...EMPTY_DRAFT, deal: 'rent' })).toBe(true);
    expect(
      hasDraftData({
        ...EMPTY_DRAFT,
        photos: [{ uri: 'file:///a.jpg', assetId: null, width: 1, height: 1 }],
      }),
    ).toBe(true);
  });
});

describe('sendErrorOf', () => {
  it('picks the words by the error code', () => {
    expect(sendErrorOf(new UplinkApiError('RATE_LIMITED', 'slow down'))).toBe('rateLimited');
    expect(sendErrorOf(new UplinkApiError('VALIDATION_FAILED', 'bad'))).toBe('invalid');
    expect(sendErrorOf(new UplinkApiError('INTERNAL', 'boom'))).toBe('generic');
    expect(sendErrorOf(new UplinkApiError('IDEMPOTENCY_IN_PROGRESS', 'busy'))).toBe('generic');
    expect(sendErrorOf(new UplinkApiError('PAYLOAD_TOO_LARGE', 'big'))).toBe('generic');
    expect(sendErrorOf(new UplinkApiError('NETWORK', 'gone'))).toBe('network');
    expect(sendErrorOf(new TypeError('Network request failed'))).toBe('network');
  });
});
