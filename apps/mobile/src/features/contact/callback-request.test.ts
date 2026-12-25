import { UplinkApiError } from '@uplink/api-client';
import { checkCallback, sendErrorKey } from './callback-request';

describe('checkCallback', () => {
  it('turns Arabic-Indic and Persian digits, spaces and dashes into E.164', () => {
    const arabic = checkCallback(
      { name: ' Sara ', phone: '٠٧٥٠ ١٢٣-٤٥٦٧', time: 'evening' },
      'UPL-0001',
      'ar',
    );
    expect(arabic.request).toEqual({
      channel: 'callback',
      listingCode: 'UPL-0001',
      locale: 'ar',
      name: 'Sara',
      phone: '+9647501234567',
      preferredTime: 'evening',
    });
    const persian = checkCallback(
      { name: 'Ali', phone: '۰۷۷۰۱۲۳۴۵۶۷', time: 'any' },
      'UPL-0001',
      'ckb',
    );
    expect(persian.request?.phone).toBe('+9647701234567');
  });

  it('says which answers are missing or wrong', () => {
    expect(
      checkCallback({ name: '  ', phone: '', time: 'any' }, 'UPL-0001', 'en').problems,
    ).toEqual({
      name: 'missing',
      phone: 'missing',
    });
    expect(
      checkCallback({ name: 'Ali', phone: '0750', time: 'any' }, 'UPL-0001', 'en').problems,
    ).toEqual({
      phone: 'invalid',
    });
  });

  it('refuses a name with direction tricks in it', () => {
    const checked = checkCallback(
      { name: 'Ali\u202e', phone: '07501234567', time: 'any' },
      'UPL-0001',
      'en',
    );
    expect(checked.problems).toEqual({ name: 'invalid' });
  });
});

describe('sendErrorKey', () => {
  it('picks words by the error code', () => {
    const error = (code: ConstructorParameters<typeof UplinkApiError>[0]) =>
      new UplinkApiError(code, 'x');
    expect(sendErrorKey(error('RATE_LIMITED'))).toBe('contact.errors.rateLimited');
    expect(sendErrorKey(error('NOT_FOUND'))).toBe('contact.errors.gone');
    expect(sendErrorKey(error('VALIDATION_FAILED'))).toBe('contact.errors.invalid');
    expect(sendErrorKey(error('NETWORK'))).toBe('contact.errors.network');
    expect(sendErrorKey(error('INTERNAL'))).toBe('states.errorBody');
    expect(sendErrorKey(new Error('other'))).toBe('states.errorBody');
  });
});
