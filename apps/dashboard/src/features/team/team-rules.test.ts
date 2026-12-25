import { createSampleApi } from '@uplink/api-client/sample';
import { describe, expect, it } from 'vitest';
import { isTaken, keepsAnOwner, memberUpdate, needsTwoStep } from './team-rules';

const sampleTeam = () => createSampleApi().staff.listTeam();

describe('needsTwoStep', () => {
  it('flags active owners and admins without two-step sign-in only', () => {
    expect(needsTwoStep({ role: 'admin', hasTotp: false, isActive: true })).toBe(true);
    expect(needsTwoStep({ role: 'owner', hasTotp: true, isActive: true })).toBe(false);
    expect(needsTwoStep({ role: 'agent', hasTotp: false, isActive: true })).toBe(false);
    expect(needsTwoStep({ role: 'admin', hasTotp: false, isActive: false })).toBe(false);
  });
});

describe('keepsAnOwner', () => {
  it('refuses to take away the last active owner', async () => {
    const team = await sampleTeam();
    const owner = team.find(({ role }) => role === 'owner');
    if (!owner) throw new Error('The samples have an owner.');
    expect(keepsAnOwner(team, owner.id, { role: 'admin', isActive: true })).toBe(false);
    expect(keepsAnOwner(team, owner.id, { role: 'owner', isActive: false })).toBe(false);
    const admin = team.find(({ role }) => role === 'admin');
    if (!admin) throw new Error('The samples have an admin.');
    expect(keepsAnOwner(team, admin.id, { role: 'owner', isActive: true })).toBe(true);
  });
});

describe('memberUpdate', () => {
  it('sends the version read and keeps what did not change', async () => {
    const [member] = await sampleTeam();
    if (!member) throw new Error('The samples have a team.');
    expect(memberUpdate(member, { isActive: false })).toEqual({
      version: member.version,
      role: member.role,
      isActive: false,
    });
  });
});

describe('isTaken', () => {
  it('matches an email whatever its capitals', async () => {
    const team = await sampleTeam();
    expect(isTaken(team, ' ARAM.sample@example.com ')).toBe(true);
    expect(isTaken(team, 'new.person@example.com')).toBe(false);
  });
});
