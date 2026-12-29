import { getServerApi } from '@/lib/server-api';
import { getTranslate } from '@/lib/translate';
import { PageHeader } from '@/ui';
import { AreasBoard } from './areas-board';

/**
 * The areas are loaded on the server, as on the overview, so the first paint shows the tree
 * instead of waiting for the scripts and a request through the dashboard to the API. The board
 * takes them over in the browser. A failed load here shows the page's error state.
 */
export const AreasPage = async () => {
  const api = await getServerApi();
  const [t, areas] = await Promise.all([getTranslate(), api.staff.listAreas({})]);
  return (
    <>
      <PageHeader title={t('dashboard.nav.areas')} />
      <AreasBoard initialAreas={areas} />
    </>
  );
};
