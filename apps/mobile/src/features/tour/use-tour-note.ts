import { useCallback, useState } from 'react';
import { storage } from '@/lib/storage';

/** The short messages of the tour, named like their words in the `tour` messages. */
export type TourNoteKind =
  'gyroscopeHint' | 'gyroscopeDenied' | 'gyroscopeUnavailable' | 'lowMemory';

export type TourNote = { readonly kind: TourNoteKind };

/** Set once the visitor has seen the hint to move their phone. */
export const GYROSCOPE_HINT_KEY = 'tour.gyroscopeHintSeen';

/** One short message at a time; a newer one takes its place. */
export const useTourNote = () => {
  const [note, setNote] = useState<TourNote | null>(null);
  const show = (kind: TourNoteKind) => {
    setNote({ kind });
  };
  // The same function every render, so the note's timer is not started again by other changes.
  const hide = useCallback(() => {
    setNote(null);
  }, []);
  return {
    note,
    show,
    hide,
    /** The first time the visitor follows the phone's movement, a hint says what to do. */
    showHintOnce: () => {
      if (storage.getBoolean(GYROSCOPE_HINT_KEY) === true) return;
      storage.set(GYROSCOPE_HINT_KEY, true);
      show('gyroscopeHint');
    },
    /** The phone is no longer followed: the hint goes, any other message stays. */
    hideHint: () => {
      setNote((shown) => (shown?.kind === 'gyroscopeHint' ? null : shown));
    },
  };
};
