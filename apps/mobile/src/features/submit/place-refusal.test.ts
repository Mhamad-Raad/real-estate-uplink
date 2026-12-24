import { UplinkApiError } from '@uplink/api-client';
import { submissionPlaceRuleCodes } from '@uplink/contracts';
import { isPlaceRefusal } from './place-refusal';

const refused = (rule: string) =>
  new UplinkApiError('VALIDATION_FAILED', 'Refused', { details: { rule } });

describe('isPlaceRefusal', () => {
  it.each(submissionPlaceRuleCodes)('sends the owner back to the area for %s', (rule) => {
    expect(isPlaceRefusal(refused(rule))).toBe(true);
  });

  it('does so for NOT_FOUND from older servers', () => {
    expect(isPlaceRefusal(new UplinkApiError('NOT_FOUND', 'Gone'))).toBe(true);
  });

  it('leaves other refusals and failures alone', () => {
    expect(isPlaceRefusal(refused('bedrooms_missing'))).toBe(false);
    expect(isPlaceRefusal(new UplinkApiError('VALIDATION_FAILED', 'Refused'))).toBe(false);
    expect(isPlaceRefusal(new UplinkApiError('RATE_LIMITED', 'Slow down'))).toBe(false);
    expect(isPlaceRefusal(new Error('offline'))).toBe(false);
  });
});
