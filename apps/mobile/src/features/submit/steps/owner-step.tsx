import { SUBMISSION_LIMITS } from '@uplink/contracts';
import { useTranslation } from 'react-i18next';
import { PhoneField, TextField } from '@/ui';
import { submitForm } from '../form-store';
import type { StepProps } from './step-props';

export const OwnerStep = ({ draft, problems }: StepProps) => {
  const { t } = useTranslation();
  const phoneError =
    draft.ownerPhone.trim() === '' ? 'submit.errors.phoneMissing' : 'phone.invalid';
  return (
    <>
      <TextField
        testID="submit-name"
        label={t('submit.fields.name')}
        value={draft.ownerName}
        onChangeText={(ownerName) => {
          submitForm.editDraft({ ownerName });
        }}
        error={problems.has('ownerName') ? t('submit.errors.name') : undefined}
        maxLength={SUBMISSION_LIMITS.name}
        textContentType="name"
        autoComplete="name"
        returnKeyType="next"
      />
      <PhoneField
        testID="submit-phone"
        value={draft.ownerPhone}
        onChangeText={(ownerPhone) => {
          submitForm.editDraft({ ownerPhone });
        }}
        error={problems.has('ownerPhone') ? t(phoneError) : undefined}
      />
    </>
  );
};
