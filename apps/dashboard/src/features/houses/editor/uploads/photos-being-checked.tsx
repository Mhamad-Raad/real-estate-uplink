'use client';

import type { StaffListing } from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useHouseFiles } from './use-house-files';

/** Beside "add more photos": some may be there already and only not be checked yet. */
export const PhotosBeingChecked = ({ listing }: { readonly listing: StaffListing }) => {
  const { t } = useTranslation();
  const { data = [] } = useHouseFiles(listing);
  const checked = data.filter(({ kind, status }) => kind === 'photo' && status === 'processing');
  return (
    <p role="status" className="text-caption text-text-2">
      {checked.length > 0 &&
        t('dashboardUploads.beingChecked', { files: formatNumber(checked.length) })}
    </p>
  );
};
