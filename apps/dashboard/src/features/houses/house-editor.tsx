import { isolateLtr } from '@uplink/i18n';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getTranslate } from '@/lib/translate';
import { PageHeader, TabLinks } from '@/ui';
import { EDITOR_TABS, editorTabHref } from './editor-tabs';
import { EditorStatus } from './editor/status-bar';

export const houseEditorMetadata = async (code: string): Promise<Metadata> => {
  const t = await getTranslate();
  return { title: t('dashboardHouses.editorTitle', { code: isolateLtr(code) }) };
};

/** The editor around every tab: the house's name and the tab links. */
export const HouseEditor = async ({
  code,
  children,
}: {
  readonly code: string;
  readonly children: ReactNode;
}) => {
  const t = await getTranslate();
  return (
    <>
      <PageHeader title={t('dashboardHouses.editorTitle', { code: isolateLtr(code) })}>
        <EditorStatus code={code} />
      </PageHeader>
      <TabLinks
        label={t('dashboardHouses.sections')}
        tabs={EDITOR_TABS.map((tab) => ({
          href: editorTabHref(code, tab),
          label: t(`dashboardHouses.tabs.${tab}`),
        }))}
      />
      {children}
    </>
  );
};
