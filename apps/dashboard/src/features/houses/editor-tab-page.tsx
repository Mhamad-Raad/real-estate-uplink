import { getTranslate } from '@/lib/translate';
import type { EditorTab } from './editor-tabs';
import { HouseTab } from './editor/house-tab';

/** One tab of the house editor. The house is read in the browser, through the API hooks. */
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
      <HouseTab code={code} tab={tab} />
    </section>
  );
};
