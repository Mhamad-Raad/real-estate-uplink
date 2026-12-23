import { submissionStatusSchema } from '@uplink/contracts';
import { createSampleApi } from '@uplink/api-client/sample';
import { describe, expect, it } from 'vitest';
import { nextStatuses, submissionUpdate } from './submission-status';

describe('nextStatuses', () => {
  it('walks new, contacted, visit planned, then converted', () => {
    expect(nextStatuses('new')).toEqual(['contacted', 'rejected']);
    expect(nextStatuses('contacted')).toEqual(['visit_planned', 'rejected']);
    expect(nextStatuses('visit_planned')).toEqual(['converted', 'rejected']);
  });

  it('ends at converted and rejected', () => {
    expect(nextStatuses('converted')).toEqual([]);
    expect(nextStatuses('rejected')).toEqual([]);
  });

  it('never goes back to new or skips the visit', () => {
    for (const status of submissionStatusSchema.options) {
      expect(nextStatuses(status)).not.toContain('new');
    }
    expect(nextStatuses('new')).not.toContain('converted');
  });
});

describe('submissionUpdate', () => {
  const sample = async () => {
    const api = createSampleApi();
    const [first] = (await api.staff.listSubmissions({ status: 'new' }, { limit: 1 })).items;
    if (!first) throw new Error('The samples have a new submission.');
    return { ...first, assignedTo: null };
  };

  it('sends the version read and keeps what did not change', async () => {
    const submission = await sample();
    expect(submissionUpdate(submission, { assignedTo: 'someone' })).toEqual({
      version: submission.version,
      status: 'new',
      listingId: null,
      assignedTo: 'someone',
    });
  });

  it('sends a reason only with a rejection, and the house only with a conversion', async () => {
    const submission = await sample();
    expect(
      submissionUpdate(submission, { status: 'rejected', rejectReason: 'Too far' }),
    ).toMatchObject({ status: 'rejected', rejectReason: 'Too far', listingId: null });
    expect(
      submissionUpdate(submission, { status: 'contacted', rejectReason: 'ignored' }),
    ).not.toHaveProperty('rejectReason');
    expect(
      submissionUpdate(submission, { status: 'converted', listingId: 'house-1' }).listingId,
    ).toBe('house-1');
    expect(submissionUpdate(submission, { listingId: 'house-1' }).listingId).toBeNull();
  });
});
