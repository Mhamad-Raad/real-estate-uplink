'use client';

import { useStaffAreas } from '@uplink/api-client';
import { type AreaKind, type AreaWrite, pickText, type StaffArea } from '@uplink/contracts';
import { Plus } from 'lucide-react';
import { useDeferredValue, useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useCan } from '@/lib/staff-role';
import { useLocale } from '@/lib/use-locale';
import { Button, EmptyState, ErrorState, Field, Input, LoadingRows, Sheet } from '@/ui';
import { AreaEditor } from './area-editor';
import { type AreaActions, AreaRow } from './area-rows';
import { areaTree, newArea, writableArea } from './area-tree';

type Editing = { readonly area: StaffArea | undefined; readonly start: AreaWrite };

const Tree = ({
  areas,
  search,
  ...actions
}: { readonly areas: readonly StaffArea[]; readonly search: string } & Omit<
  AreaActions,
  'isSearching'
>) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const headingId = useId();
  const tree = useMemo(() => areaTree(areas, locale, search), [areas, locale, search]);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h2 id={headingId} className="text-title-3">
        {t('dashboardAreas.tree')}
      </h2>
      {tree.length === 0 ? (
        <p role="status" className="text-body text-text-2">
          {t('dashboardAreas.noMatch')}
        </p>
      ) : (
        <ul className="flex flex-col gap-1">
          {tree.map((node) => (
            <AreaRow
              key={node.area.id}
              node={node}
              isSearching={search.trim() !== ''}
              {...actions}
            />
          ))}
        </ul>
      )}
    </section>
  );
};

/** Every place we list houses in, as the app's area pickers and search use them. */
export const AreasBoard = ({ initialAreas }: { readonly initialAreas?: readonly StaffArea[] }) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const canEdit = useCan('editAreasAndSettings');
  const areas = useStaffAreas({}, initialAreas);
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [editing, setEditing] = useState<Editing>();
  const close = () => {
    setEditing(undefined);
  };
  const onAdd = (kind: AreaKind, parent: StaffArea | null) => {
    setEditing({ area: undefined, start: newArea(kind, parent?.id ?? null) });
  };
  const body = () => {
    if (areas.isPending) return <LoadingRows />;
    if (areas.data === undefined) return <ErrorState onRetry={() => void areas.refetch()} />;
    if (areas.data.length === 0) {
      return (
        <EmptyState title={t('dashboardAreas.emptyTitle')} body={t('dashboardAreas.emptyBody')} />
      );
    }
    return (
      <Tree
        areas={areas.data}
        search={deferredSearch}
        canEdit={canEdit}
        onEdit={(area) => {
          setEditing({ area, start: writableArea(area) });
        }}
        onAdd={onAdd}
        onConflict={() => void areas.refetch()}
      />
    );
  };
  const title = editing?.area
    ? t('dashboardAreas.editTitle', { name: pickText(editing.area.name, locale) })
    : t(`dashboardAreas.newTitle.${editing?.start.kind ?? 'governorate'}`);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-4">
        <div className="w-72">
          <Field label={t('dashboardAreas.search')} hint={t('dashboardAreas.searchHint')}>
            {(control) => (
              <Input
                {...control}
                type="search"
                dir="auto"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                }}
              />
            )}
          </Field>
        </div>
        {canEdit && (
          <Button
            className="self-start"
            onClick={() => {
              onAdd('governorate', null);
            }}
          >
            <Plus aria-hidden className="size-4" />
            {t('dashboardAreas.addGovernorate')}
          </Button>
        )}
      </div>
      {!canEdit && (
        <p role="note" className="rounded-input bg-surface-2 p-3 text-body text-text-2">
          {t('dashboardAreas.readOnly')}
        </p>
      )}
      {body()}
      <Sheet
        open={editing !== undefined}
        onOpenChange={(isOpen) => {
          if (!isOpen) close();
        }}
        title={title}
      >
        {editing && areas.data && (
          <AreaEditor
            key={editing.area?.id ?? 'new'}
            area={editing.area}
            start={editing.start}
            areas={areas.data}
            onReloaded={(fresh) => {
              // The sheet may have been closed, or opened for another area, while it was read.
              setEditing((open) =>
                open?.area?.id === fresh.id ? { area: fresh, start: writableArea(fresh) } : open,
              );
            }}
            onDone={close}
          />
        )}
      </Sheet>
    </div>
  );
};
