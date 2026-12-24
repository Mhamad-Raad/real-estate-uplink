import { createSubmissionRequestSchema } from '@uplink/contracts';
import { sampleAreaId } from '@uplink/contracts/samples';
import { hasUnsavedSubmission, submitForm } from './form-store';

const request = createSubmissionRequestSchema.parse({
  ownerName: 'Hama',
  ownerPhone: '+9647501234567',
  areaId: sampleAreaId('sarchnar'),
  propertyType: 'house',
  deal: 'sale',
  askingPrice: { amount: 100, currency: 'USD' },
  locale: 'en',
  consent: true,
});

describe('submitForm', () => {
  afterEach(() => {
    submitForm.reset();
  });

  it('keeps edits, the step and the checked steps until it is reset', () => {
    const listener = jest.fn();
    const stop = submitForm.subscribe(listener);
    submitForm.editDraft({ ownerName: 'Hama' });
    submitForm.goTo('price');
    submitForm.markChecked(['owner']);
    expect(submitForm.get()).toMatchObject({ step: 'price', draft: { ownerName: 'Hama' } });
    expect(submitForm.get().checked.has('owner')).toBe(true);
    expect(hasUnsavedSubmission()).toBe(true);
    expect(listener).toHaveBeenCalledTimes(3);
    submitForm.reset();
    expect(submitForm.get()).toMatchObject({ step: 'owner', draft: { ownerName: '' } });
    expect(submitForm.get().checked.size).toBe(0);
    expect(hasUnsavedSubmission()).toBe(false);
    stop();
  });

  it('reuses the key for the same request and makes a new one when it changes', () => {
    const first = submitForm.keyFor(request);
    expect(submitForm.keyFor({ ...request })).toBe(first);
    const changed = submitForm.keyFor({ ...request, ownerName: 'Shno' });
    expect(changed).not.toBe(first);
    submitForm.reset();
    expect(submitForm.keyFor({ ...request, ownerName: 'Shno' })).not.toBe(changed);
  });
});
