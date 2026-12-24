import { createSampleApi } from '@uplink/api-client/sample';
import { leadStatusSchema, PAGE_LIMIT, type StaffLead } from '@uplink/contracts';
import { describe, expect, it } from 'vitest';
import { leadColumns, leadUpdate, statusOfTarget } from './lead-board';

const sampleLeads = async (): Promise<readonly StaffLead[]> => {
  const api = createSampleApi();
  return (await api.staff.listLeads({}, { limit: PAGE_LIMIT.max })).items;
};

describe('leadColumns', () => {
  it('has every status once, in order, and puts each lead in its column', async () => {
    const leads = await sampleLeads();
    const columns = leadColumns(leads);
    expect(columns.map(({ status }) => status)).toEqual(leadStatusSchema.options);
    expect(columns.flatMap((column) => column.leads)).toHaveLength(leads.length);
    for (const column of columns) {
      expect(column.leads.every(({ status }) => status === column.status)).toBe(true);
      const times = column.leads.map(({ createdAt }) => createdAt);
      expect(times).toEqual(times.toSorted().toReversed());
    }
  });

  it('keeps empty columns', () => {
    expect(leadColumns([]).every(({ leads }) => leads.length === 0)).toBe(true);
  });
});

describe('statusOfTarget', () => {
  it('reads a column id and refuses anything else', () => {
    expect(statusOfTarget('won')).toBe('won');
    expect(statusOfTarget('lead-1')).toBeUndefined();
    expect(statusOfTarget(undefined)).toBeUndefined();
  });
});

describe('leadUpdate', () => {
  it('keeps the notes and assignee on a status change', async () => {
    const [lead] = await sampleLeads();
    if (!lead) throw new Error('The samples have leads.');
    const withNotes = { ...lead, notes: 'Call after six', assignedTo: 'agent-1' };
    expect(leadUpdate(withNotes, { status: 'won' })).toEqual({
      version: lead.version,
      status: 'won',
      assignedTo: 'agent-1',
      notes: 'Call after six',
    });
  });

  it('clears the notes when they are emptied, and trims them', async () => {
    const [lead] = await sampleLeads();
    if (!lead) throw new Error('The samples have leads.');
    expect(leadUpdate({ ...lead, notes: 'old' }, { notes: '   ' }).notes).toBeNull();
    expect(leadUpdate(lead, { notes: '  new  ' }).notes).toBe('new');
    expect(leadUpdate(lead, { assignedTo: null }).assignedTo).toBeNull();
  });
});
