import { isolateLtr } from '@uplink/i18n';
import { useTranslation } from 'react-i18next';
import { LegalPage } from '../legal-page';

/** What we collect, as PLAN §10 lists it, including the map tile host and the install number. */
const SECTIONS = [
  'forms',
  'photos',
  'installId',
  'server',
  'usage',
  'location',
  'map',
  'device',
  'crashes',
  'sharing',
  'keep',
  'rights',
  'changes',
] as const;

/**
 * The map tile host the map feature loads from (`src/features/map/map-style`). Kept apart from the
 * words so it reads left to right inside Kurdish and Arabic text.
 */
const MAP_TILES = isolateLtr('OpenFreeMap (tiles.openfreemap.org)');

export const PrivacyScreen = () => {
  const { t } = useTranslation();
  return (
    <LegalPage
      title={t('settings.privacy')}
      lead={t('legal.privacy.lead')}
      sections={SECTIONS.map((key) => ({
        title: t(`legal.privacy.${key}.title`),
        body: t(`legal.privacy.${key}.body`, { host: MAP_TILES }),
      }))}
    />
  );
};
