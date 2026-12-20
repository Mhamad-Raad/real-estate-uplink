import { SettingsPage } from '@/features/settings';
import { readPreferences } from '@/lib/read-preferences';
import { pageTitle } from '../page-title';

export const generateMetadata = pageTitle('settings');

const Page = async () => {
  const { locale, theme } = await readPreferences();
  return <SettingsPage locale={locale} theme={theme} />;
};

export default Page;
