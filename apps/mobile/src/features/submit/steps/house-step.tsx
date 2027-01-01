import { createSubmissionRequestSchema, dealSchema, propertyTypeSchema } from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { TextField } from '@/ui';
import { AreaPicker } from '../form/area-picker';
import { ChoiceChips } from '../form/choice-chips';
import { CityChoice } from '../form/city-choice';
import { submitForm, useSubmitForm } from '../form-store';
import type { StepProps } from './step-props';

const { shape } = createSubmissionRequestSchema;
const BEDROOMS = shape.bedrooms.unwrap();
const SIZE = shape.sizeM2.unwrap();

/** Bedrooms (not for farms) and size, both optional in the contract. */
const SizeFields = ({ draft, problems }: StepProps) => {
  const { t } = useTranslation();
  const optional = (label: string) => t('submit.fields.optional', { label });
  return (
    <>
      {draft.propertyType !== 'farm' && (
        <TextField
          testID="submit-bedrooms"
          label={optional(t('submit.fields.bedrooms'))}
          value={draft.bedrooms}
          onChangeText={(bedrooms) => {
            submitForm.editDraft({ bedrooms });
          }}
          keyboardType="number-pad"
          maxLength={3}
          isLeftToRight
          error={
            problems.has('bedrooms')
              ? t('submit.errors.bedrooms', { max: formatNumber(BEDROOMS.maxValue ?? 0) })
              : undefined
          }
        />
      )}
      <TextField
        testID="submit-size"
        label={optional(t('submit.fields.size'))}
        value={draft.sizeM2}
        onChangeText={(sizeM2) => {
          submitForm.editDraft({ sizeM2 });
        }}
        keyboardType="number-pad"
        maxLength={9}
        isLeftToRight
        error={
          problems.has('sizeM2')
            ? t('submit.errors.size', {
                min: formatNumber(SIZE.minValue ?? 0),
                max: formatNumber(SIZE.maxValue ?? 0),
              })
            : undefined
        }
      />
    </>
  );
};

export const HouseStep = ({ draft, problems }: StepProps) => {
  const { t } = useTranslation();
  const { isAreaRefused } = useSubmitForm();
  const areaError = problems.has('areaId')
    ? t(isAreaRefused ? 'submit.errors.areaRefused' : 'submit.errors.area')
    : undefined;
  return (
    <>
      <CityChoice
        cityId={draft.cityId}
        onChange={(cityId) => {
          if (cityId !== draft.cityId) submitForm.editDraft({ cityId, areaId: null });
        }}
        error={draft.cityId === null ? areaError : undefined}
      />
      {draft.cityId !== null && (
        <AreaPicker
          cityId={draft.cityId}
          areaId={draft.areaId}
          onChange={(areaId) => {
            submitForm.editDraft({ areaId });
          }}
          error={areaError}
        />
      )}
      <ChoiceChips
        testID="submit-type"
        label={t('submit.fields.type')}
        options={propertyTypeSchema.options.map((type) => ({
          value: type,
          label: t(`types.${type}`),
        }))}
        value={draft.propertyType}
        onChange={(propertyType) => {
          submitForm.editDraft({ propertyType });
        }}
        error={problems.has('propertyType') ? t('submit.errors.type') : undefined}
      />
      <ChoiceChips
        testID="submit-deal"
        label={t('submit.fields.deal')}
        options={dealSchema.options.map((deal) => ({
          value: deal,
          label: t(`submit.fields.${deal}`),
        }))}
        value={draft.deal}
        onChange={(deal) => {
          submitForm.editDraft({ deal });
        }}
        error={problems.has('deal') ? t('submit.errors.deal') : undefined}
      />
      <SizeFields draft={draft} problems={problems} />
    </>
  );
};
