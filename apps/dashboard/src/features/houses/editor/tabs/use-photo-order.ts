'use client';

import { useReorderListingPhotos } from '@uplink/api-client';
import type { Photo, StaffListing } from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { moveItem } from '@/lib/move-item';
import { useLeaveGuard } from '@/lib/use-leave-guard';
import { toast } from '@/ui';
import { refusalReasonsOf, type SaveTrouble, saveTroubleOf } from '../form/refusal';
import type { Reload } from '../form/use-listing-form';
import { rebaseOrder, sameOrder } from './photo-order';

/**
 * The photo order being arranged, and the house it was read from (its version is what a save
 * sends). A newer house is followed, with photos that arrived or went meanwhile; when someone else
 * ordered them under a local order, the tab warns instead of saving over them.
 */
const useOrderedHouse = (listing: StaffListing, isSaving: boolean) => {
  const [order, setOrder] = useState(listing.photos);
  const [base, setBase] = useState(listing);
  const [trouble, setTrouble] = useState<SaveTrouble>(null);
  // While a save runs, its own result reaches the cache before the save settles; wait for it.
  // Right after it, the page may still hold the older one: only a newer version is news.
  if (listing.version > base.version && !isSaving) {
    // Unchanged here, or the same as ours (our own save landing first): theirs is the order.
    const isTheirs = sameOrder(order, base.photos) || sameOrder(order, listing.photos);
    const next = isTheirs ? listing.photos : rebaseOrder(order, base.photos, listing.photos);
    if (next !== undefined) {
      setBase(listing);
      setOrder(next);
      if (trouble === 'conflict') setTrouble(null);
    } else if (trouble !== 'conflict') {
      setTrouble('conflict');
    }
  }

  /** After a save, `sent` is the order it sent: a photo moved since then stays where it was put. */
  const startFrom = (house: StaffListing, sent?: readonly Photo[]) => {
    setBase(house);
    setOrder((now) => (sent === undefined || sameOrder(now, sent) ? house.photos : now));
    setTrouble(null);
  };
  return { order, setOrder, base, trouble, setTrouble, startFrom };
};

/** Arranging and saving a house's photo order. */
export const usePhotoOrder = (listing: StaffListing, onReload: Reload) => {
  const { t } = useTranslation();
  const reorder = useReorderListingPhotos(listing);
  const { order, setOrder, base, trouble, setTrouble, startFrom } = useOrderedHouse(
    listing,
    reorder.isPending,
  );
  const isChanged = !sameOrder(order, base.photos);
  useLeaveGuard(isChanged);

  const move = (from: number, to: number) => {
    setOrder((photos) => moveItem(photos, from, to));
  };

  const save = () => {
    setTrouble(null);
    const sent = order;
    reorder.mutate(
      { version: base.version, photoIds: sent.map(({ id }) => id) },
      {
        onSuccess: (saved) => {
          startFrom(saved, sent);
          toast.success(t('dashboardHouses.photos.saved'));
        },
        onError: (error) => {
          setTrouble(saveTroubleOf(error));
        },
      },
    );
  };

  const reload = () => {
    void onReload().then((fresh) => {
      if (fresh === undefined) return;
      // Nobody else ordered the photos: the order made here still fits, with those that arrived.
      const kept = rebaseOrder(order, base.photos, fresh.photos);
      startFrom(fresh);
      if (kept !== undefined) setOrder(kept);
    });
  };

  return {
    order,
    move,
    save,
    reload,
    undo: () => {
      setOrder(base.photos);
    },
    isChanged,
    isSaving: reorder.isPending,
    trouble,
    reasons: refusalReasonsOf(reorder.error),
  };
};
