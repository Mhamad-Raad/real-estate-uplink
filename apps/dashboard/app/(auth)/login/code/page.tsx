import type { Metadata } from 'next';
import { LoginCodePage } from '@/features/auth';
import { getTranslate } from '@/lib/translate';

export const generateMetadata = async (): Promise<Metadata> => {
  const t = await getTranslate();
  return { title: t('dashboardAuth.codeTitle') };
};

export default LoginCodePage;
