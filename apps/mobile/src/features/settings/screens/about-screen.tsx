import { isolateLtr } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { appVersion } from '../app-version';
import { LegalPage } from '../legal-page';

const SECTIONS = ['tours', 'price', 'contact', 'list', 'studio'] as const;

export const AboutScreen = () => {
  const { t } = useTranslation();
  return (
    <LegalPage
      title={t('settings.about')}
      lead={t('legal.about.lead')}
      sections={SECTIONS.map((key) => ({
        title: t(`legal.about.${key}.title`),
        body: t(`legal.about.${key}.body`),
      }))}
      footer={
        appVersion === null ? undefined : t('legal.version', { version: isolateLtr(appVersion) })
      }
    />
  );
};
