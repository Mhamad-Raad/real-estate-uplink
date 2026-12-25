'use client';

import { useTranslation } from 'react-i18next';
import { type FieldErrorKey, PASSWORD_LIMITS } from './sign-in-forms';

/** A field's error message in the page's language, with the password limits where it names them. */
export const useFieldError = () => {
  const { t } = useTranslation();
  return (key: FieldErrorKey): string => t(`dashboardAuth.errors.${key}`, PASSWORD_LIMITS);
};
