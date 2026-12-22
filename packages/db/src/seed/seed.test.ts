import { createSamples } from '@uplink/contracts/samples';
import { describe, expect, it } from 'vitest';
import { assertSeedAllowed, SeedRefusedError } from './seed.ts';

describe('assertSeedAllowed', () => {
  it('lets the samples into local, test and staging databases', () => {
    for (const env of [undefined, 'development', 'test']) {
      expect(() => {
        assertSeedAllowed(env, createSamples());
      }).not.toThrow();
    }
  });

  it('never seeds production', () => {
    expect(() => {
      assertSeedAllowed('production', createSamples());
    }).toThrow(SeedRefusedError);
  });

  it('refuses a phone number outside the fake range', () => {
    const samples = createSamples();
    const [first] = samples.submissions;
    if (first === undefined) throw new Error('The samples have submissions.');
    samples.submissions[0] = { ...first, ownerPhone: '+9647701234567' };
    expect(() => {
      assertSeedAllowed('development', samples);
    }).toThrow('fake range');
  });

  it('refuses a row that is not marked as a sample', () => {
    const samples = createSamples();
    const [first] = samples.leads;
    if (first === undefined) throw new Error('The samples have leads.');
    samples.leads[0] = { ...first, isSample: false };
    expect(() => {
      assertSeedAllowed('development', samples);
    }).toThrow('isSample');
  });
});
