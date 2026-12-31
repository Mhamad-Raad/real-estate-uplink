import { isSigningOut } from './signing-out';
import { hasUnsavedChanges } from './use-leave-guard';

/** Nobody is signed in any more, or it is someone else (or the same member in another role). */
export type SessionChange = { readonly kind: 'ended' | 'changed' };

let leftFor: string | undefined;
let change: SessionChange | undefined;
const listeners = new Set<() => void>();

const tell = (next: SessionChange | undefined) => {
  change = next;
  for (const listener of listeners) listener();
};

/**
 * Leaves a page whose session is no longer the one it was drawn for. The browser asks first when
 * something is unsaved; that is done once per `now` (who is signed in now), and whoever stays is
 * told what to do instead, each time it comes up again.
 */
export const leaveForSession = (now: string, kind: SessionChange['kind'], leave: () => void) => {
  if (isSigningOut()) return;
  const isAsked = now === leftFor && hasUnsavedChanges();
  leftFor = now;
  if (!isAsked) leave();
  if (hasUnsavedChanges()) tell({ kind });
};

/** The page and the session belong together (again), or the page is gone. */
export const settleSession = () => {
  leftFor = undefined;
  if (change !== undefined) tell(undefined);
};

/** For `useSyncExternalStore`. */
export const sessionChange = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  read: () => change,
  readOnServer: () => undefined,
};

/** Who is signed in when nobody is. */
export const NOBODY = 'nobody';
