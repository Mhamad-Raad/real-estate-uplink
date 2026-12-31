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

const sameOrder = (a: readonly Photo[], b: readonly Photo[]) =>
  a.length === b.length && a.every((photo, index) => photo.id === b[index]?.id);

/**
 * The photo order being arranged, and the house it was read from (its version is what a save
 * sends). A newer house is followed when nothing moved here or its order is unchanged; when its
 * photos changed under a local order, the tab warns instead of saving over them.
 */
const useOrderedHouse = (listing: StaffListing, isSaving: boolean) => {
  const [order, setOrder] = useState(listing.photos);
  const [base, setBase] = useState(listing);
  const [trouble, setTrouble] = useState<SaveTrouble>(null);
  // While a save runs, its own result reaches the cache before the save settles; wait for it.
  // Right after it, the page may still hold the older one: only a newer version is news.
  if (listing.version > base.version && !isSaving) {
    if (sameOrder(order, base.photos)) {
      setBase(listing);
      setOrder(listing.photos);
      if (trouble === 'conflict') setTrouble(null);
    } else if (sameOrder(base.photos, listing.photos) || sameOrder(order, listing.photos)) {
      // Their order is the same as before, or the same as ours (our own save landing first).
      setBase(listing);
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
      // Something else in the house changed, not its photos: the order made here still fits.
      startFrom(fresh, sameOrder(base.photos, fresh.photos) ? base.photos : undefined);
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
