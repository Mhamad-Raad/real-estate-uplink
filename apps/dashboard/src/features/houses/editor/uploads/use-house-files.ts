'use client';

import { useListingMedia, useRefreshListingMedia } from '@uplink/api-client';
import type { StaffListing, StaffMedia } from '@uplink/contracts';
import { useEffect, useRef } from 'react';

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

/** The files of a house. When one becomes ready or goes away, the house is read again too. */
export const useHouseFiles = (listing: StaffListing) => {
  const media = useListingMedia(listing.id);
  const refresh = useRefreshListingMedia(listing.id);
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });
  const news = media.data === undefined ? '' : newsFor(listing, media.data);
  // Once for each piece of news, so two answers that never agree cannot go round forever.
  useEffect(() => {
    if (news !== '') void latest.current();
  }, [news]);
  return media;
};
