'use client';

import { Accessibility } from '@dnd-kit/dom';
import { DragDropProvider } from '@dnd-kit/react';
import { isSortable } from '@dnd-kit/react/sortable';
import { pickText, type StaffHomeSection } from '@uplink/contracts';
import { formatNumber } from '@uplink/i18n';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { useCities } from '@/lib/use-cities';
import { useLocale } from '@/lib/use-locale';
import { SectionRow } from './section-row';
import { useSectionWrites } from './use-section-writes';

type AccessibilityOptions = NonNullable<ConstructorParameters<typeof Accessibility>[1]>;

/** Announcements and instructions for moving a section with the keyboard, in our words. */
const useAccessibility = (titleOf: (id: unknown) => string) => {
  const { t } = useTranslation();
  const place = (index: number) => formatNumber(index + 1);
  const options: AccessibilityOptions = {
    screenReaderInstructions: { draggable: t('dashboardHomeSections.dragHelp') },
    announcements: {
      dragstart: ({ operation: { source } }) =>
        source ? t('dashboardHomeSections.picked', { title: titleOf(source.id) }) : undefined,
      dragover: ({ operation: { source } }) =>
        isSortable(source)
          ? t('dashboardHomeSections.over', {
              title: titleOf(source.id),
              position: place(source.index),
            })
          : undefined,
      dragend: ({ operation: { source }, canceled }) => {
        if (!isSortable(source)) return undefined;
        const title = titleOf(source.id);
        return canceled
          ? t('dashboardHomeSections.cancelled', { title })
          : t('dashboardHomeSections.dropped', { title, position: place(source.index) });
      },
    },
  };
  return Accessibility.configure(options);
};

type SectionListProps = {
  readonly sections: readonly StaffHomeSection[];
  readonly canEdit: boolean;
  readonly onEdit: (section: StaffHomeSection) => void;
};

/** The sections in the order the app shows them, sortable by drag or by the arrows. */
export const SectionList = ({ sections, canEdit, onEdit }: SectionListProps) => {
  const { t } = useTranslation();
  const locale = useLocale();
  const cities = useCities();
  const headingId = useId();
  const { shown, move, toggle, isBusy } = useSectionWrites(sections);
  const titleOf = (id: unknown) => {
    const section = shown.find((item) => item.id === id);
    const title = section ? pickText(section.title, locale) : '';
    return title === '' ? t('dashboardHomeSections.untitled') : title;
  };
  const cityName = (id: string | null) =>
    cities.find((city) => city.id === id)?.name ?? t('dashboardHomeSections.everyCity');
  const accessibility = useAccessibility(titleOf);
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div>
        <h2 id={headingId} className="text-title-3">
          {t('dashboardHomeSections.list')}
        </h2>
        {canEdit && <p className="text-caption text-text-3">{t('dashboardHomeSections.hint')}</p>}
      </div>
      <DragDropProvider
        plugins={(defaults) => [...defaults, accessibility]}
        onDragEnd={({ operation: { source }, canceled }) => {
          if (canceled || !isSortable(source)) return;
          if (source.initialIndex !== source.index) move(source.initialIndex, source.index);
        }}
      >
        <ol className="flex flex-col gap-2">
          {shown.map((section, index) => (
            <SectionRow
              key={section.id}
              section={section}
              title={titleOf(section.id)}
              cityName={cityName(section.cityId)}
              index={index}
              count={shown.length}
              canEdit={canEdit}
              isBusy={isBusy}
              onMove={(to) => {
                move(index, to);
              }}
              onToggle={(isActive) => {
                toggle(section, titleOf(section.id), isActive);
              }}
              onEdit={() => {
                onEdit(section);
              }}
            />
          ))}
        </ol>
      </DragDropProvider>
    </section>
  );
};
