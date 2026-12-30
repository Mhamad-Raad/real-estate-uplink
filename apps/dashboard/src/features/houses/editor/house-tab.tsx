'use client';

import { isUplinkApiError, useStaffListing } from '@uplink/api-client';
import type { StaffListing } from '@uplink/contracts';
import { ErrorState } from '@/ui';
import type { EditorTab } from '../editor-tabs';
import { HouseByCode } from '../shared/house-by-code';
import { EditorSkeleton, HouseNotFound } from './editor-states';
import type { Reload } from './form/use-listing-form';
import { DetailsTab } from './tabs/details-tab';
import { HistoryTab } from './tabs/history-tab';
import { LocationTab } from './tabs/location-tab';
import { PhotosTab } from './tabs/photos-tab';
import { PricesTab } from './tabs/prices-tab';
import { TourTab } from './tabs/tour-tab';
import { TranslationsTab } from './tabs/translations-tab';

type TabProps = {
  readonly tab: EditorTab;
  readonly listing: StaffListing;
  readonly onReload: Reload;
};

const TabContent = ({ tab, listing, onReload }: TabProps) => {
  const props = { listing, onReload };
  switch (tab) {
    case 'details':
      return <DetailsTab {...props} />;
    case 'prices':
      return <PricesTab {...props} />;
    case 'location':
      return <LocationTab {...props} />;
    case 'photos':
      return <PhotosTab {...props} />;
    case 'tour':
      return <TourTab listing={listing} />;
    case 'translations':
      return <TranslationsTab {...props} />;
    case 'history':
      return <HistoryTab listing={listing} />;
  }
};

const LoadedHouse = ({ id, tab }: { readonly id: string; readonly tab: EditorTab }) => {
  const house = useStaffListing(id);
  if (house.isPending) return <EditorSkeleton />;
  if (house.data === undefined) {
    if (isUplinkApiError(house.error) && house.error.code === 'NOT_FOUND') {
      return <HouseNotFound />;
    }
    return (
      <ErrorState
        onRetry={() => {
          void house.refetch();
        }}
      />
    );
  }
  // Taken from this photographer while the page was open: the copy still here is not theirs to see.
  if (isUplinkApiError(house.error) && house.error.code === 'FORBIDDEN') return <HouseNotFound />;
  return (
    <TabContent
      tab={tab}
      listing={house.data}
      onReload={async () => {
        const fresh = await house.refetch();
        // After a failed read the old house is still there; taking it would drop what was typed.
        return fresh.isSuccess ? fresh.data : undefined;
      }}
    />
  );
};

/** One tab of the house editor, for the house with this code. */
export const HouseTab = ({ code, tab }: { readonly code: string; readonly tab: EditorTab }) => (
  <HouseByCode
    code={code}
    loading={<EditorSkeleton />}
    notFound={<HouseNotFound />}
    error={(retry) => <ErrorState onRetry={retry} />}
  >
    {(id) => <LoadedHouse id={id} tab={tab} />}
  </HouseByCode>
);
