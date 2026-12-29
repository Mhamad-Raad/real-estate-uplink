import { act, renderHook } from '@testing-library/react';
import { SAMPLE_STAFF_AUTH } from '@uplink/api-client/sample';
import { afterEach, describe, expect, it } from 'vitest';
import { tokenInHash, useResetToken } from './reset-token';

const { resetToken } = SAMPLE_STAFF_AUTH;

afterEach(() => {
  window.history.replaceState(null, '', '/');
});

describe('tokenInHash', () => {
  it('tells a token from a missing or wrong one', () => {
    expect(tokenInHash(`#token=${resetToken}`)).toBe(resetToken);
    expect(tokenInHash('#other=1')).toBe('missing');
    expect(tokenInHash('#token=nope')).toBe('invalid');
  });
});

describe('useResetToken', () => {
  it('keeps the token and takes it out of the address, leaving the rest', () => {
    window.history.replaceState(
      { kept: true },
      '',
      `/login/password?from=mail#token=${resetToken}`,
    );
    const { result } = renderHook(() => useResetToken());
    expect(result.current).toBe(resetToken);
    expect(window.location.pathname).toBe('/login/password');
    expect(window.location.search).toBe('?from=mail');
    expect(window.location.hash).toBe('');
    expect(window.history.state).toEqual({ kept: true });
  });

  it('is missing without a link, and takes a link opened later in the same tab', () => {
    window.history.replaceState(null, '', '/login/password');
    const { result } = renderHook(() => useResetToken());
    expect(result.current).toBe('missing');
    act(() => {
      window.location.hash = `#token=${resetToken}`;
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(result.current).toBe(resetToken);
    expect(window.location.hash).toBe('');
  });
});
