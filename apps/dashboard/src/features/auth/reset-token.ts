'use client';

import { passwordResetTokenSchema } from '@uplink/contracts';
import { useState, useSyncExternalStore } from 'react';

/**
 * The token from an invite or reset link (`/login/password#token=…`). It sits after the `#`, so it
 * never reaches a server log or a Referer header.
 */
export const tokenInHash = (hash: string) => {
  const token = new URLSearchParams(hash.replace(/^#/, '')).get('token');
  if (token === null) return 'missing';
  return passwordResetTokenSchema.safeParse(token).success ? token : 'invalid';
};

type ResetToken = ReturnType<typeof tokenInHash>;

const dropHash = () => {
  const { pathname, search } = window.location;
  window.history.replaceState(window.history.state, '', pathname + search);
};

/**
 * Takes the token out of the address as soon as the page has it, so it does not stay in the
 * history, a bookmark or a copied address. A later link opened in the same tab replaces it.
 */
const createTokenStore = () => {
  let kept: ResetToken | undefined;
  const take = () => {
    const inAddress = tokenInHash(window.location.hash);
    if (inAddress === 'missing') {
      kept ??= 'missing';
      return;
    }
    kept = inAddress;
    dropHash();
  };
  return {
    subscribe: (onChange: () => void) => {
      const onHash = () => {
        take();
        onChange();
      };
      onHash();
      window.addEventListener('hashchange', onHash);
      return () => {
        window.removeEventListener('hashchange', onHash);
      };
    },
    read: () => kept,
  };
};

/** Undefined until the browser has read the address; the server never sees the token. */
export const useResetToken = () => {
  const [store] = useState(createTokenStore);
  return useSyncExternalStore(store.subscribe, store.read, () => undefined);
};
