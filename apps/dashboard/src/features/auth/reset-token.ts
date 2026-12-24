'use client';

import { passwordResetTokenSchema } from '@uplink/contracts';
import { useSyncExternalStore } from 'react';

const subscribe = (onChange: () => void) => {
  window.addEventListener('hashchange', onChange);
  return () => {
    window.removeEventListener('hashchange', onChange);
  };
};

/**
 * The token from an invite or reset link (`/login/password#token=…`). It sits after the `#`, so it
 * never reaches a server log or a Referer header.
 */
export const tokenInHash = (hash: string) => {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('token');
  if (token === null) return 'missing';
  return passwordResetTokenSchema.safeParse(token).success ? token : 'invalid';
};

const readToken = () => tokenInHash(window.location.hash);

/** Undefined until the browser has read the address; the server never sees the token. */
export const useResetToken = () => useSyncExternalStore(subscribe, readToken, () => undefined);
