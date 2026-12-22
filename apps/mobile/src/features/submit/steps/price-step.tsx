import { currencySchema, UNITS_PER_WHOLE } from '@uplink/contracts';
import { formatMoney } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { useLocale } from '@/lib/locale';
import { AppText, SegmentedControl, TextField } from '@/ui';
import { PhotoPicker } from '../form/photo-picker';
import { submitForm } from '../form-store';
import { parseWholeNumber } from '../submission-form';
import type { StepProps } from './step-props';

const CURRENCY_WORD = { USD: 'submit.fields.usd', IQD: 'submit.fields.iqd' } as const;

export const PriceStep = ({ draft, problems }: StepProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const whole = parseWholeNumber(draft.price);
  const isReadable = whole !== null && Number.isSafeInteger(whole) && whole > 0;
  return (
    <>
      <SegmentedControl
        label={t('submit.fields.currency')}
        options={currencySchema.options.map((currency) => ({
          value: currency,
          label: t(CURRENCY_WORD[currency]),
        }))}
        value={draft.currency}
        onChange={(currency) => {
          submitForm.editDraft({ currency });
        }}
      />
      <TextField
        testID="submit-price"
        label={t('submit.fields.price')}
        value={draft.price}
        onChangeText={(price) => {
          submitForm.editDraft({ price });
        }}
        keyboardType="number-pad"
        maxLength={20}
        isLeftToRight
        error={problems.has('askingPrice') ? t('submit.errors.price') : undefined}
      />
      {isReadable && (
        <AppText variant="monoPrice" tone="accent" accessibilityLiveRegion="polite">
          {formatMoney(
            { amount: whole * UNITS_PER_WHOLE[draft.currency], currency: draft.currency },
            locale,
          )}
        </AppText>
      )}
      {draft.deal === 'rent' && (
        <AppText variant="caption" tone="text3">
          {t('submit.fields.priceRentHint')}
        </AppText>
      )}
      <PhotoPicker
        photos={draft.photos}
        onChange={(photos) => {
          submitForm.editDraft({ photos });
        }}
      />
    </>
  );
};
