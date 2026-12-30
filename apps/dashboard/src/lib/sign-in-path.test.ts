import { describe, expect, it } from 'vitest';
import { checkedReturnPath, pageAfterSignIn, returnPathOf, signInPath } from './sign-in-path';

describe('the page to come back to after sign-in', () => {
  it.each([
    ['/houses/UPL-0001/prices', '/houses/UPL-0001/prices'],
    ['/houses?status=published&q=%DA%95', '/houses?status=published&q=%DA%95'],
    ['/houses?next=https://evil.example', '/houses?next=https://evil.example'],
    ['/houses/../areas#x', '/areas'],
  ])('%s is one', (value, path) => {
    expect(checkedReturnPath(value)).toBe(path);
  });

  it.each([
    'https://evil.example/',
    '//evil.example',
    '///evil.example',
    '/\\evil.example',
    '\\\\evil.example',
    '/\t/evil.example',
    '/\n/evil.example',
    '/.//evil.example',
    '/x/..//evil.example',
    '/%2e//evil.example',
    '//user@evil.example/houses',
    ' //evil.example',
    '%2F%2Fevil.example',
    '%252F%252Fevil.example',
    '/\r\n/evil.example',
    '\u0000//evil.example',
    '/\t\\evil.example',
    '/%2e%2e//evil.example',
    'http:evil.example',
    'javascript:alert(1)',
    'houses',
    '',
    '/',
    '/login',
    '/login/code?from=/areas',
    '/areas/../login',
    '/v1/staff/areas',
    undefined,
    ['/areas', '/houses'],
  ])('%j is not', (value) => {
    expect(checkedReturnPath(value)).toBeUndefined();
  });

  // These stay a (missing) page of ours: nothing after us decodes the path into another address.
  it.each([
    '/%2F/evil.example',
    '/%2Fevil.example',
    '/%5Cevil.example',
    '/%5C%5Cevil.example',
    '/%09/evil.example',
    '/%252F%252Fevil.example',
    '/@evil.example',
    '/houses/\\evil.example',
    '/houses\r\nLocation: https://evil.example',
    '/houses\u0000//evil.example',
    '/houses\u2028//evil.example',
  ])('%j stays on this site', (value) => {
    const path = checkedReturnPath(value) ?? '';
    expect(path).toMatch(/^\/[^/\\]/);
    // Nothing raw is left that a browser or a header could read another way.
    expect(path).toMatch(/^[\x21-\x7e]+$/);
    expect(new URL(path, 'https://dashboard.example').origin).toBe('https://dashboard.example');
    expect(checkedReturnPath(path)).toBe(path);
  });

  it('goes along through the steps, and comes back out the same', async () => {
    const from = '/houses?status=published&q=a+b';
    const address = signInPath(from, '/login/code');
    const [step, query] = address.split('?');
    expect(step).toBe('/login/code');
    const searchParams = Promise.resolve(Object.fromEntries(new URLSearchParams(query)));
    expect(await returnPathOf({ searchParams })).toBe(from);
  });

  it('is left out for the overview, where sign-in leads anyway, and for a wrong one', () => {
    expect(signInPath('/overview')).toBe('/login');
    expect(signInPath('//evil.example')).toBe('/login');
    expect(signInPath(null)).toBe('/login');
  });
});

describe('after a full sign-in', () => {
  it('opens the page asked for, or the overview', () => {
    const done = { twoFactorSetupRequired: false };
    expect(pageAfterSignIn(done, checkedReturnPath('/areas'))).toBe('/areas');
    expect(pageAfterSignIn(done, undefined)).toBe('/overview');
  });

  it('sets two-factor up first when it must, and remembers the page', () => {
    const setup = { twoFactorSetupRequired: true };
    expect(pageAfterSignIn(setup, undefined)).toBe('/login/two-factor');
    expect(pageAfterSignIn(setup, checkedReturnPath('/areas'))).toBe(
      '/login/two-factor?from=%2Fareas',
    );
  });
});
