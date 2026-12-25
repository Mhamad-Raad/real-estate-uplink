import { isolateLtr } from '@uplink/i18n';
import type { Metadata } from 'next';
import { getTranslate } from '@/lib/translate';
import { TourEditorScreen } from './tour-editor-screen';

export const tourEditorMetadata = async (code: string): Promise<Metadata> => {
  const t = await getTranslate();
  return { title: t('dashboardTours.editorTitle', { code: isolateLtr(code) }) };
};

export const TourEditorPage = ({ code }: { readonly code: string }) => (
  <TourEditorScreen code={code} />
);
