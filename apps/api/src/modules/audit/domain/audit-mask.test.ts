import { describe, expect, it } from 'vitest';
import { maskPrivateFields, PRIVATE_VALUE } from './audit-mask.ts';

describe('maskPrivateFields', () => {
  it.each([
    'password',
    'passwordHash',
    'token',
    'accessToken',
    'refreshToken',
    'idToken',
    'secret',
    'totpSecret',
    'backupCodes',
    'installId',
    'ipAddress',
    'userAgent',
    'rejectReason',
    'banReason',
    'apiKey',
    'privateKey',
    'whatsapp',
    'identifier',
    'contactPhone',
    'billingEmail',
    'fullName',
    'displayName',
  ])('hides %s', (field) => {
    expect(maskPrivateFields({ [field]: 'value' })).toEqual({ [field]: PRIVATE_VALUE });
  });

  it.each(['owner_phone', 'OwnerPhone', 'OWNER_NAME', 'access_token', 'install-id', 'ip_address'])(
    'hides %s, whatever its case or separators',
    (field) => {
      expect(maskPrivateFields({ [field]: 'value' })).toEqual({ [field]: PRIVATE_VALUE });
    },
  );

  it('hides private fields at any depth, in objects and lists', () => {
    expect(
      maskPrivateFields({ owner: { phone: '+9647500000200' }, sessions: [{ token: 'abc' }] }),
    ).toEqual({ owner: { phone: PRIVATE_VALUE }, sessions: [{ token: PRIVATE_VALUE }] });
  });

  it('keeps ordinary fields, and empty private ones as they were', () => {
    const at = new Date('2026-12-23T10:00:00Z');
    expect(
      maskPrivateFields({
        status: 'published',
        nameI18n: { ckb: 'سلێمانی' },
        ourPrice: 9_500_000,
        phone: null,
        publishedAt: at,
      }),
    ).toEqual({
      status: 'published',
      nameI18n: { ckb: 'سلێمانی' },
      ourPrice: 9_500_000,
      phone: null,
      publishedAt: at,
    });
  });

  it('keeps translated names, which are not about a person', () => {
    expect(
      maskPrivateFields({ nameI18n: { ckb: 'سلێمانی' }, name_i18n: { ckb: 'هەولێر' } }),
    ).toEqual({
      nameI18n: { ckb: 'سلێمانی' },
      name_i18n: { ckb: 'هەولێر' },
    });
  });

  it('hides fields only private in some entities there, and nowhere else', () => {
    expect(maskPrivateFields({ value: '123456' }, 'staffVerification')).toEqual({
      value: PRIVATE_VALUE,
    });
    expect(maskPrivateFields({ value: 1320 }, 'setting')).toEqual({ value: 1320 });
  });
});
