import type { Metadata } from 'next';
import type { NavKey } from '@/features/shell';
import { getTranslate } from '@/lib/translate';

export const pageTitle = (section: NavKey) => async (): Promise<Metadata> => {
  const t = await getTranslate();
  return { title: t(`dashboard.nav.${section}`) };
};
