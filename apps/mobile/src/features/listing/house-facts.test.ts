import { createTranslator } from '@uplink/i18n/messages';
import { houseFacts } from './house-facts';

const t = createTranslator('en').t;

describe('houseFacts', () => {
  it('lists the facts a house has, in order', () => {
    const facts = houseFacts(
      {
        propertyType: 'apartment',
        facts: {
          bedrooms: 3,
          bathrooms: 2,
          sizeM2: 1200,
          floorNumber: 0,
          yearBuilt: 2015,
          furnished: true,
        },
        deedType: 'title_deed',
      },
      'en',
      t,
    );
    expect(facts.map(({ key }) => key)).toEqual([
      'type',
      'bedrooms',
      'bathrooms',
      'size',
      'floorNumber',
      'yearBuilt',
      'furnished',
      'deed',
    ]);
    const value = (key: string) => facts.find((fact) => fact.key === key)?.value;
    expect(value('type')).toBe('Apartment');
    expect(value('floorNumber')).toBe('Ground floor');
    expect(value('yearBuilt')).toContain('2015');
    expect(value('size')).toContain('1,200');
    expect(value('furnished')).toBe('Yes');
    expect(value('deed')).toBe('Title deed');
  });

  it('leaves out bedrooms and bathrooms for a farm without them', () => {
    const facts = houseFacts(
      { propertyType: 'farm', facts: { sizeM2: 200, landM2: 5000, furnished: false } },
      'ckb',
      createTranslator('ckb').t,
    );
    expect(facts.map(({ key }) => key)).toEqual(['type', 'size', 'land', 'furnished']);
  });
});
