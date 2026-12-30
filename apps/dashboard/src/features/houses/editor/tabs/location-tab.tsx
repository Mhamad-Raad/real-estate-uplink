'use client';

import {
  locationPrecisionSchema,
  pointSchema,
  type Point,
  type StaffListing,
} from '@uplink/contracts';
import dynamic from 'next/dynamic';
import { useMemo, useState } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { ChoiceGroup, Skeleton } from '@/ui';
import { ListingFormFrame } from '../form/editor-form';
import { TextField } from '../form/fields';
import { type Reload, useListingForm } from '../form/use-listing-form';
import { FormSection } from '../form-section';
import { degreesText, type LocationValues, locationSlice, pointOf } from './location-values';

type Form = ReturnType<typeof useListingForm<LocationValues>>['form'];

// The map library is large and needs the browser: it loads only on this tab.
const LocationMap = dynamic(() => import('./location-map').then((module) => module.LocationMap), {
  ssr: false,
  loading: () => <Skeleton className="h-80 w-full rounded-card lg:h-96" />,
});

export const LocationTab = ({
  listing,
  onReload,
}: {
  readonly listing: StaffListing;
  readonly onReload: Reload;
}) => {
  const { t } = useTranslation();
  const state = useListingForm(listing, locationSlice, onReload);
  return (
    <ListingFormFrame state={state} label={t('dashboardHouses.location.heading')}>
      <LocationFields form={state.form} start={listing.location} />
    </ListingFormFrame>
  );
};

/** The pin on the map, the typed position, and how exactly customers see it. */
export const LocationFields = ({
  form,
  start,
}: {
  readonly form: Form;
  /** Where the map opens while there is no valid position. */
  readonly start: Point;
}) => {
  const { t } = useTranslation();
  const canEdit = useCan('editHouses');
  const [mapFailed, setMapFailed] = useState(false);
  const typed = useWatch({ control: form.control, name: 'location' });
  const precision = useWatch({ control: form.control, name: 'locationPrecision' });
  const parsed = pointSchema.safeParse(pointOf(typed));
  const lat = parsed.data?.lat;
  const lng = parsed.data?.lng;
  // A new object on every render would move the map each time; only a changed position should.
  const point = useMemo(
    () => (lat === undefined || lng === undefined ? undefined : { lat, lng }),
    [lat, lng],
  );

  const pick = ({ lat, lng }: Point) => {
    const options = { shouldDirty: true, shouldValidate: true } as const;
    form.setValue('location.lat', degreesText(lat), options);
    form.setValue('location.lng', degreesText(lng), options);
  };

  return (
    <FormSection
      title={t('dashboardHouses.location.heading')}
      hint={t('dashboardHouses.location.mapHint')}
      isWide
    >
      <LocationMap
        point={point}
        start={start}
        label={t('dashboardHouses.location.map')}
        pinLabel={t('dashboardHouses.location.pin')}
        canPick={canEdit}
        onPick={pick}
        onFail={setMapFailed}
      />
      {mapFailed && (
        <p role="status" className="text-caption text-warning">
          {t('dashboardHouses.location.mapError')}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField<LocationValues>
          form={form}
          name="location.lat"
          label={t('dashboardHouses.location.lat')}
          inputMode="decimal"
          dir="ltr"
        />
        <TextField<LocationValues>
          form={form}
          name="location.lng"
          label={t('dashboardHouses.location.lng')}
          inputMode="decimal"
          dir="ltr"
        />
      </div>
      <Controller
        control={form.control}
        name="locationPrecision"
        render={({ field }) => (
          <ChoiceGroup
            label={t('dashboardHouses.location.precision')}
            value={field.value}
            onChange={field.onChange}
            options={locationPrecisionSchema.options.map((value) => ({
              value,
              label: t(`dashboardHouses.location.${value}`),
            }))}
          />
        )}
      />
      <p className="text-body text-text-2">
        {precision === 'exact'
          ? t('dashboardHouses.location.exactHint')
          : t('dashboardHouses.location.approximateHint')}
      </p>
    </FormSection>
  );
};
