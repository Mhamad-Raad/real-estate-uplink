import { describe, expect, it } from 'vitest';
import { newTotpSecret, totpUri, verifyTotp } from './totp.ts';

// RFC 6238, appendix B: the SHA-1 key and times, with the last six digits of each code.
const RFC_KEY = '12345678901234567890';
const at = (seconds: number) => seconds * 1000;
const VECTORS: readonly (readonly [number, string])[] = [
  [59, '287082'],
  [1_111_111_109, '081804'],
  [1_111_111_111, '050471'],
  [1_234_567_890, '005924'],
  [2_000_000_000, '279037'],
  [20_000_000_000, '353130'],
];

describe('verifyTotp', () => {
  it('accepts the RFC 6238 test codes at their times', () => {
    for (const [seconds, code] of VECTORS) {
      expect(verifyTotp(RFC_KEY, code, at(seconds)), `T=${String(seconds)}`).toBe(true);
    }
  });

  it('accepts the step before and after, and nothing further', () => {
    // 081804 is the code of the step that holds T=1111111109 (step 37037036).
    expect(verifyTotp(RFC_KEY, '081804', at(1_111_111_109 + 30))).toBe(true);
    expect(verifyTotp(RFC_KEY, '081804', at(1_111_111_109 - 30))).toBe(true);
    expect(verifyTotp(RFC_KEY, '081804', at(1_111_111_109 + 60))).toBe(false);
    expect(verifyTotp(RFC_KEY, '081804', at(1_111_111_109 - 60))).toBe(false);
  });

  it('refuses a code of the wrong length or with other characters', () => {
    for (const code of ['28708', '2870820', '287o82', '', ' 287082']) {
      expect(verifyTotp(RFC_KEY, code, at(59)), code).toBe(false);
    }
  });

  it('refuses a code for another secret', () => {
    expect(verifyTotp(newTotpSecret(), '287082', at(59))).toBe(false);
  });
});

describe('totpUri', () => {
  it('carries the secret as base32 of its bytes, with the issuer, digits and period', () => {
    const uri = new URL(totpUri('Uplink', 'owner@example.com', RFC_KEY));
    expect(uri.protocol).toBe('otpauth:');
    expect(uri.searchParams.get('secret')).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(uri.searchParams.get('issuer')).toBe('Uplink');
    expect(uri.searchParams.get('digits')).toBe('6');
    expect(uri.searchParams.get('period')).toBe('30');
  });
});
