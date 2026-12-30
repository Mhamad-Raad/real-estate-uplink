import { setNonce } from 'get-nonce';

/**
 * Lets the libraries that add a style sheet while the page is open (dialogs, menus, dragging) put
 * the page's nonce on it. Read from the page itself: a later answer from the server carries the
 * nonce of its own request, which this page's policy does not know. `getNonce` gives it back.
 */
export const sharePageNonce = () => {
  const nonce = document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce;
  if (nonce) setNonce(nonce);
};
