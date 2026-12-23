import { normalizePhone, toLatinDigits } from '@uplink/i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextField } from './text-field';

type PhoneFieldProps = {
  readonly label?: string;
  readonly value: string;
  readonly onChangeText: (value: string) => void;
  /** False while a form sends, so what is shown is what was sent. */
  readonly isEditable?: boolean;
};

/** Accepts every way people type a number. Complains only after they leave the field. */
export const PhoneField = ({ label, value, onChangeText, isEditable = true }: PhoneFieldProps) => {
  const { t } = useTranslation();
  const [hasLeft, setHasLeft] = useState(false);
  const isInvalid = hasLeft && value.trim() !== '' && normalizePhone(value) === null;
  return (
    <TextField
      label={label ?? t('phone.label')}
      value={value}
      onChangeText={(text) => {
        onChangeText(toLatinDigits(text));
      }}
      onFocus={() => {
        setHasLeft(false);
      }}
      onBlur={() => {
        setHasLeft(true);
      }}
      error={isInvalid ? t('phone.invalid') : undefined}
      keyboardType="phone-pad"
      textContentType="telephoneNumber"
      autoComplete="tel"
      placeholder="0750 000 0000"
      isLeftToRight
      editable={isEditable}
    />
  );
};
