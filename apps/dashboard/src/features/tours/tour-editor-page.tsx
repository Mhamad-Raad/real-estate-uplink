import { isolateLtr } from '@uplink/i18n';
import type { Metadata } from 'next';
import { getTranslate } from '@/lib/translate';
import { ComingSoon } from '@/ui';

export const tourEditorMetadata = async (code: string): Promise<Metadata> => {
  const t = await getTranslate();
  return { title: t('dashboardTours.editorTitle', { code: isolateLtr(code) }) };
};

export const TourEditorPage = async ({ code }: { readonly code: string }) => {
  const t = await getTranslate();
  return <ComingSoon title={t('dashboardTours.editorTitle', { code: isolateLtr(code) })} />;
};
