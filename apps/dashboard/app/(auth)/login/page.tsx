import type { Metadata } from 'next';
import { LoginPage } from '@/features/auth';
import { getTranslate } from '@/lib/translate';

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslate();
  return { title: t('dashboardAuth.title') };
};

export default LoginPage;
