'use client';

import type { DragEndEvent } from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import { useReorderListingPhotos } from '@uplink/api-client';
import type { Photo, StaffListing } from '@uplink/contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from '@/ui';
import { type Reload, type SaveTrouble, saveTroubleOf } from '../form/use-listing-form';

const sameOrder = (a: readonly Photo[], b: readonly Photo[]) =>
  a.length === b.length && a.every((photo, index) => photo.id === b[index]?.id);

/**
 * The photo order being arranged, and the house it was read from (its version is what a save
 * sends). A newer house is followed when nothing moved here or its order is unchanged; when its
 * photos changed under a local order, the tab warns instead of saving over them.
 */
const useOrderedHouse = (listing: StaffListing) => {
  const [order, setOrder] = useState(listing.photos);
  const [base, setBase] = useState(listing);
  const [trouble, setTrouble] = useState<SaveTrouble>(null);
  if (listing.version !== base.version) {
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

  const startFrom = (house: StaffListing) => {
    setBase(house);
    setOrder(house.photos);
    setTrouble(null);
  };
  return { order, setOrder, base, trouble, setTrouble, startFrom };
};

/** Arranging and saving a house's photo order. */
export const usePhotoOrder = (listing: StaffListing, onReload: Reload) => {
  const { t } = useTranslation();
  const reorder = useReorderListingPhotos(listing.id);
  const { order, setOrder, base, trouble, setTrouble, startFrom } = useOrderedHouse(listing);

  const move = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    setOrder((photos) =>
      arrayMove(
        photos,
        photos.findIndex(({ id }) => id === active.id),
        photos.findIndex(({ id }) => id === over.id),
      ),
    );
  };

  const save = () => {
    setTrouble(null);
    reorder.mutate(
      { version: base.version, photoIds: order.map(({ id }) => id) },
      {
        onSuccess: (saved) => {
          startFrom(saved);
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
      if (fresh !== undefined) startFrom(fresh);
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
    isChanged: !sameOrder(order, base.photos),
    isSaving: reorder.isPending,
    trouble,
  };
};
