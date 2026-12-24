import { sampleAreaId, SAMPLE_EPOCH } from '@uplink/contracts/samples';
import { createIdempotencyKey } from '../src/index.ts';
import { createSampleApi } from '../src/sample/index.ts';
import { describeStaffListingsContract } from './contract/staff-listings-contract.ts';

describeStaffListingsContract('sample adapter', () => ({
  staff: createSampleApi({ now: () => SAMPLE_EPOCH }).staff,
  newKey: createIdempotencyKey,
  write: () => ({
    propertyType: 'house',
    price: { currency: 'USD', official: 15_000_000, ours: 14_500_000, terms: { kind: 'cash' } },
    facts: { bedrooms: 4, bathrooms: 3, sizeM2: 250, landM2: 300, furnished: false },
    features: ['garden', 'parking'],
    areaId: sampleAreaId('sarchnar'),
    location: { lat: 35.5745, lng: 45.3905 },
    locationPrecision: 'exact',
    title: { ckb: 'خانووی تاقیکردنەوە', en: 'Contract house' },
    description: { ckb: 'خانوویەک بۆ تاقیکردنەوە.' },
    owner: { name: 'Sample Owner', phone: '+9647500000990' },
    featured: null,
  }),
}));
