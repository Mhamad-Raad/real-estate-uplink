'use client';

import { useStaffAreas } from '@uplink/api-client';
import {
  type DeedType,
  deedTypeSchema,
  featureCodeSchema,
  type PropertyType,
  propertyTypeSchema,
  type StaffListing,
} from '@uplink/contracts';
import { useMemo } from 'react';
import { Controller, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Checkbox } from '@/ui';
import { ListingFormFrame } from '../form/editor-form';
import { SelectField, SwitchField, TextField } from '../form/fields';
import { type Reload, useListingForm } from '../form/use-listing-form';
import { FormSection } from '../form-section';
import { useUiLocale } from '@/lib/use-ui-locale';
import { areaOptions } from './area-options';
import { PhotographerSection } from './photographer-section';
import { type DetailsValues, detailsSlice, type FactField, factFieldsFor } from './details-values';

type Form = ReturnType<typeof useListingForm<DetailsValues>>['form'];

/** The areas a house can be put in; see `areaOptions`. */
const useAreaOptions = (keepId: string | undefined) => {
  const areas = useStaffAreas();
  const locale = useUiLocale();
  return useMemo(() => areaOptions(areas.data ?? [], locale, keepId), [areas.data, locale, keepId]);
};

const FACT_WORDS = {
  bedrooms: 'dashboardHouses.details.bedrooms',
  bathrooms: 'dashboardHouses.details.bathrooms',
  landM2: 'dashboardHouses.details.land',
  floors: 'dashboardHouses.details.floors',
  floorNumber: 'dashboardHouses.details.floorNumber',
  yearBuilt: 'dashboardHouses.details.yearBuilt',
} as const satisfies Record<FactField, string>;

const AboutSection = ({ form }: { readonly form: Form }) => {
  const { t } = useTranslation();
  const type = useWatch({ control: form.control, name: 'propertyType' });
  const options = useAreaOptions(form.formState.defaultValues?.areaId);
  return (
    <FormSection title={t('dashboardHouses.details.heading')}>
      <SelectField<DetailsValues, PropertyType>
        form={form}
        name="propertyType"
        label={t('dashboardHouses.details.type')}
        placeholder={t('dashboardHouses.details.type')}
        options={propertyTypeSchema.options.map((value) => ({ value, label: t(`types.${value}`) }))}
      />
      <SelectField<DetailsValues, string>
        form={form}
        name="areaId"
        label={t('dashboardHouses.details.area')}
        placeholder={t('dashboardHouses.details.areaPlaceholder')}
        options={options}
      />
      <TextField<DetailsValues>
        form={form}
        name="facts.sizeM2"
        label={t('dashboardHouses.details.size')}
        inputMode="numeric"
        dir="ltr"
      />
      {factFieldsFor(type).map((field) => (
        <TextField<DetailsValues>
          key={field}
          form={form}
          name={`facts.${field}`}
          label={t(FACT_WORDS[field])}
          inputMode="numeric"
          dir="ltr"
          {...(field === 'floorNumber' && { hint: t('dashboardHouses.details.floorNumberHint') })}
        />
      ))}
      <SelectField<DetailsValues, DeedType | 'none'>
        form={form}
        name="deedType"
        label={t('dashboardHouses.details.deed')}
        placeholder={t('dashboardHouses.details.deedNone')}
        options={[
          { value: 'none', label: t('dashboardHouses.details.deedNone') },
          ...deedTypeSchema.options.map((value) => ({
            value,
            label: t(`dashboardHouses.deeds.${value}`),
          })),
        ]}
      />
      <div className="flex items-end">
        <SwitchField<DetailsValues>
          form={form}
          name="facts.furnished"
          label={t('dashboardHouses.details.furnished')}
        />
      </div>
    </FormSection>
  );
};

const FeaturesSection = ({ form }: { readonly form: Form }) => {
  const { t } = useTranslation();
  return (
    <FormSection title={t('dashboardHouses.details.features')} isWide>
      <Controller
        control={form.control}
        name="features"
        render={({ field }) => (
          <div
            role="group"
            aria-label={t('dashboardHouses.details.features')}
            className="grid gap-x-6 sm:grid-cols-2 lg:grid-cols-4"
          >
            {featureCodeSchema.options.map((feature) => (
              <Checkbox
                key={feature}
                label={t(`dashboardHouses.features.${feature}`)}
                checked={field.value.includes(feature)}
                onCheckedChange={(checked) => {
                  // Kept in the contract's order, so the saved list never depends on click order.
                  field.onChange(
                    featureCodeSchema.options.filter((code) =>
                      code === feature ? checked : field.value.includes(code),
                    ),
                  );
                }}
              />
            ))}
          </div>
        )}
      />
    </FormSection>
  );
};

const OwnerSection = ({ form }: { readonly form: Form }) => {
  const { t } = useTranslation();
  return (
    <FormSection
      title={t('dashboardHouses.details.owner')}
      hint={t('dashboardHouses.details.ownerHint')}
    >
      <TextField<DetailsValues>
        form={form}
        name="owner.name"
        label={t('dashboardHouses.details.ownerName')}
      />
      <TextField<DetailsValues>
        form={form}
        name="owner.phone"
        label={t('dashboardHouses.details.ownerPhone')}
        inputMode="tel"
        dir="ltr"
      />
      <div className="sm:col-span-2 lg:col-span-3">
        <TextField<DetailsValues>
          form={form}
          name="internalNotes"
          label={t('dashboardHouses.details.notes')}
          hint={t('dashboardHouses.details.notesHint')}
          multiline
        />
      </div>
    </FormSection>
  );
};

/** Type, area, facts, features, and for those who handle the deal, the private owner details. */
export const DetailsFields = ({
  form,
  showsOwner,
}: {
  readonly form: Form;
  readonly showsOwner: boolean;
}) => (
  <>
    <AboutSection form={form} />
    <FeaturesSection form={form} />
    {showsOwner && <OwnerSection form={form} />}
  </>
);

export const DetailsTab = ({
  listing,
  onReload,
}: {
  readonly listing: StaffListing;
  readonly onReload: Reload;
}) => {
  const { t } = useTranslation();
  const state = useListingForm(listing, detailsSlice, onReload);
  return (
    <div className="flex flex-col gap-6">
      <PhotographerSection listing={listing} onReload={onReload} />
      <ListingFormFrame state={state} label={t('dashboardHouses.details.heading')}>
        {/* The owner is left out of the answer for roles that do not handle the deal. */}
        <DetailsFields form={state.form} showsOwner={listing.owner !== undefined} />
      </ListingFormFrame>
    </div>
  );
};
