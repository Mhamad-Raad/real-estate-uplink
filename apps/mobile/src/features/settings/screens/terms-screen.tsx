import { useTranslation } from 'react-i18next';
import { LegalPage } from '../legal-page';

const SECTIONS = [
  'service',
  'prices',
  'details',
  'listing',
  'use',
  'liability',
  'changes',
  'questions',
] as const;

export const TermsScreen = () => {
  const { t } = useTranslation();
  return (
    <LegalPage
      title={t('settings.terms')}
      lead={t('legal.terms.lead')}
      sections={SECTIONS.map((key) => ({
        title: t(`legal.terms.${key}.title`),
        body: t(`legal.terms.${key}.body`),
      }))}
    />
  );
};
