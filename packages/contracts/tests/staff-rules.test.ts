import { describe, expect, it } from 'vitest';
import {
  AREA_PARENT_KIND,
  areaKindSchema,
  childAreaKind,
  keepsAnOwner,
  nextSubmissionStatuses,
  submissionStatusSchema,
} from '../src/index.ts';
import { createSamples } from '../src/samples/index.ts';

describe('area nesting', () => {
  it('puts cities in governorates and neighbourhoods in cities', () => {
    expect(AREA_PARENT_KIND).toEqual({
      governorate: null,
      city: 'governorate',
      neighborhood: 'city',
    });
  });

  it('names the kind that goes inside each kind', () => {
    expect(areaKindSchema.options.map((kind) => [kind, childAreaKind(kind)])).toEqual([
      ['governorate', 'city'],
      ['city', 'neighborhood'],
      ['neighborhood', null],
    ]);
  });
});

describe('the submission flow', () => {
  it('walks new, contacted, visit planned, then converted, and rejects from any open step', () => {
    expect(nextSubmissionStatuses('new')).toEqual(['contacted', 'rejected']);
    expect(nextSubmissionStatuses('contacted')).toEqual(['visit_planned', 'rejected']);
    expect(nextSubmissionStatuses('visit_planned')).toEqual(['converted', 'rejected']);
  });

  it('ends at converted and rejected', () => {
    expect(nextSubmissionStatuses('converted')).toEqual([]);
    expect(nextSubmissionStatuses('rejected')).toEqual([]);
  });

  it('never goes back to new', () => {
    for (const status of submissionStatusSchema.options) {
      expect(nextSubmissionStatuses(status)).not.toContain('new');
    }
  });
});

describe('keepsAnOwner', () => {
  const owner = { id: 'owner', role: 'owner', isActive: true, isSample: false } as const;
  const agent = { id: 'agent', role: 'agent', isActive: true, isSample: false } as const;
  const demoted = { role: 'admin', isActive: true } as const;
  const turnedOff = { role: 'owner', isActive: false } as const;

  it('refuses to demote or turn off the last active owner', () => {
    expect(keepsAnOwner([owner, agent], 'owner', demoted)).toBe(false);
    expect(keepsAnOwner([owner, agent], 'owner', turnedOff)).toBe(false);
    const resting = { ...owner, id: 'resting', isActive: false };
    expect(keepsAnOwner([owner, resting], 'owner', demoted)).toBe(false);
  });

  it('allows it while another active owner stays', () => {
    const second = { ...owner, id: 'second' };
    expect(keepsAnOwner([owner, second], 'owner', demoted)).toBe(true);
  });

  it('allows every change that takes no owner away, also in a team without one', () => {
    expect(keepsAnOwner([owner, agent], 'agent', { role: 'owner', isActive: true })).toBe(true);
    expect(keepsAnOwner([agent], 'agent', { role: 'agent', isActive: false })).toBe(true);
  });

  it('does not count a sample owner beside real members', () => {
    const sample = { ...owner, id: 'sample', isSample: true };
    expect(keepsAnOwner([owner, sample], 'owner', demoted)).toBe(false);
    expect(keepsAnOwner([owner, sample], 'sample', demoted)).toBe(true);
  });

  it('guards the owner of a team made only of samples', () => {
    const { team } = createSamples();
    const owners = team.filter(({ role, isActive }) => role === 'owner' && isActive);
    expect(owners).toHaveLength(1);
    expect(keepsAnOwner(team, owners[0]?.id ?? '', demoted)).toBe(false);
  });
});
