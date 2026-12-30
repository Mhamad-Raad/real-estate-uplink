'use client';

import { type AreaKind, childAreaKind, type StaffArea } from '@uplink/contracts';
import { ChevronDown, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Badge, Button, cn, focusRing } from '@/ui';
import type { AreaNode } from './area-tree';
import { ArchiveArea } from './archive-area';

export type AreaActions = {
  readonly canEdit: boolean;
  /** Everything is open while a search is on, so every match shows. */
  readonly isSearching: boolean;
  readonly onEdit: (area: StaffArea) => void;
  readonly onAdd: (kind: AreaKind, parent: StaffArea) => void;
  /** Someone else changed an area first: the areas must be read again. */
  readonly onConflict: () => void;
};

const ADD_WORD = { city: 'addCity', neighborhood: 'addNeighborhood' } as const;

const RowActions = ({
  node,
  canEdit,
  onEdit,
  onAdd,
  onConflict,
}: { readonly node: AreaNode } & AreaActions) => {
  const { t } = useTranslation();
  // An archived area takes no new areas.
  const child = node.area.archivedAt === null ? childAreaKind(node.area.kind) : null;
  if (!canEdit) return null;
  return (
    <>
      {child !== null && child !== 'governorate' && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t(`dashboardAreas.${ADD_WORD[child]}`, { name: node.name })}
          onClick={() => {
            onAdd(child, node.area);
          }}
        >
          <Plus aria-hidden className="size-4" />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon"
        aria-label={t('dashboardAreas.edit', { name: node.name })}
        onClick={() => {
          onEdit(node.area);
        }}
      >
        <Pencil aria-hidden className="size-4" />
      </Button>
      <ArchiveArea area={node.area} name={node.name} onConflict={onConflict} />
    </>
  );
};

/** One area, its other spellings, and the areas inside it behind a disclosure. */
export const AreaRow = ({ node, ...actions }: { readonly node: AreaNode } & AreaActions) => {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(node.area.kind === 'governorate');
  const hasChildren = node.children.length > 0;
  const showChildren = hasChildren && (isOpen || actions.isSearching);
  return (
    <li className="flex flex-col gap-1">
      <div className="flex items-center gap-1 rounded-input border border-line bg-surface p-1">
        {hasChildren ? (
          <button
            type="button"
            aria-expanded={showChildren}
            aria-label={t(showChildren ? 'dashboardAreas.hide' : 'dashboardAreas.show', {
              name: node.name,
            })}
            disabled={actions.isSearching}
            onClick={() => {
              setIsOpen(!isOpen);
            }}
            className={cn(
              'flex size-11 shrink-0 items-center justify-center rounded-chip text-text-3 hover:bg-surface-2',
              focusRing,
            )}
          >
            <ChevronDown
              aria-hidden
              className={cn(
                'size-5 motion-safe:transition-transform',
                !showChildren && 'rtl:rotate-90 ltr:-rotate-90',
              )}
            />
          </button>
        ) : (
          <span aria-hidden className="size-11 shrink-0" />
        )}
        {/* On a phone the badge goes under the words: there is no room beside them. */}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1 px-1 sm:flex-row sm:items-center">
          <div className="flex w-full min-w-0 flex-col sm:w-auto sm:flex-1">
            <span className="truncate text-body-strong" dir="auto">
              {node.name}
            </span>
            <span className="text-caption text-text-3">
              {t(`dashboardAreas.kinds.${node.area.kind}`)}
              {hasChildren && ` · ${t('dashboardAreas.inside', { count: node.children.length })}`}
              {node.area.aliases.length > 0 &&
                ` · ${t('dashboardAreas.aliasesCount', { count: node.area.aliases.length })}`}
            </span>
          </div>
          {node.area.archivedAt !== null && <Badge>{t('dashboardAreas.archived')}</Badge>}
        </div>
        <RowActions node={node} {...actions} />
      </div>
      {showChildren && (
        <ul className="flex flex-col gap-1 ps-6">
          {node.children.map((child) => (
            <AreaRow key={child.area.id} node={child} {...actions} />
          ))}
        </ul>
      )}
    </li>
  );
};
