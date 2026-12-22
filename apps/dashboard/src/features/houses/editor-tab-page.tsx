import { isolateLtr } from '@uplink/i18n';
import Link from 'next/link';
import { getTranslate } from '@/lib/translate';
import { buttonStyles, EmptyState } from '@/ui';
import type { EditorTab } from './editor-tabs';

/** One tab of the house editor, until it is built. The tour tab leads to the tour editor. */
export const EditorTabPage = async ({
  code,
  tab,
}: {
  readonly code: string;
  readonly tab: EditorTab;
}) => {
  const t = await getTranslate();
  return (
    <section aria-label={t(`dashboardHouses.tabs.${tab}`)}>
      <EmptyState
        title={t('dashboard.soon.title')}
        body={t('dashboard.soon.body')}
        action={
          tab === 'tour' ? (
            <Link
              href={`/tours/${encodeURIComponent(code)}`}
              className={buttonStyles({ variant: 'secondary' })}
            >
              {t('dashboardTours.edit', { code: isolateLtr(code) })}
            </Link>
          ) : undefined
        }
      />
    </section>
  );
};
