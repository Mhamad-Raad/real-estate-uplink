'use client';

import {
  isRefusedByApi,
  useAskWhileRefused,
  useListingMedia,
  useRefreshListingOnNews,
} from '@uplink/api-client';
import type { StaffListing, StaffMedia } from '@uplink/contracts';

const newest = (files: readonly StaffMedia[]) =>
  files.reduce<StaffMedia | undefined>(
    (latest, file) =>
      latest === undefined || Date.parse(file.createdAt) > Date.parse(latest.createdAt)
        ? file
        : latest,
    undefined,
  );

/**
 * What the files say that the house does not yet: photos that became ready or went away, or a newer
 * agreement. Empty when both agree.
 */
const newsFor = (listing: StaffListing, files: readonly StaffMedia[]) => {
  const ready = files.filter(({ status }) => status === 'ready');
  const photos = new Set(ready.filter(({ kind }) => kind === 'photo').map(({ id }) => id));
  const shown = new Set(listing.photos.map(({ id }) => id));
  const agreement = newest(ready.filter(({ kind }) => kind === 'document'))?.id;
  return [
    ...[...photos].filter((id) => !shown.has(id)),
    ...[...shown].filter((id) => !photos.has(id)),
    ...(agreement === undefined || agreement === listing.ownerAgreementMediaId ? [] : [agreement]),
  ].join();
};

/** The files may no longer be read. Reading the house again tells whether it was taken away. */
const REFUSED = 'refused';

/** The files of a house. When one becomes ready or goes away, the house is read again too. */
export const useHouseFiles = (listing: StaffListing) => {
  const media = useListingMedia(listing.id);
  const news = media.data === undefined ? '' : newsFor(listing, media.data);
  const isRefused = isRefusedByApi(media.error);
  useRefreshListingOnNews(listing.id, isRefused ? REFUSED : news);
  // Without files on screen there is nothing to take away, and the page offers to try again.
  const isStillShown = isRefused && media.data !== undefined;
  useAskWhileRefused(listing.id, isStillShown ? media.errorUpdatedAt : undefined);
  return media;
};
