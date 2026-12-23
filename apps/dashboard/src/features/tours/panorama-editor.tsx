'use client';

import '@uplink/tour-viewer/viewer.css';
import type { Tour, ViewDirection } from '@uplink/contracts';
import {
  type EditorItem,
  mountTourEditor,
  type TourEditor,
  webglSupport,
} from '@uplink/tour-viewer';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { cn, LogoGrid } from '@/ui';

/** What the page may ask of the panorama: where it looks, and to look somewhere. */
export type PanoramaHandle = Pick<TourEditor, 'view' | 'lookAt'>;

type PanoramaStatus = 'loading' | 'shown' | 'failed';

export type PanoramaEditorProps = {
  readonly tour: Tour;
  readonly sceneId: string;
  readonly selected: EditorItem | undefined;
  readonly label: string;
  readonly isPlacing: boolean;
  readonly onPick: (direction: ViewDirection) => void;
  readonly onItemSelected: (item: EditorItem) => void;
  readonly onReady: (handle: PanoramaHandle | null) => void;
};

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const Overlay = ({ title, body }: { readonly title: string; readonly body?: string }) => (
  <div
    role="status"
    className="pointer-events-none absolute inset-x-4 bottom-4 flex flex-col gap-1 rounded-card bg-scrim p-4 text-text backdrop-blur-sm [@media(prefers-reduced-transparency:reduce)]:bg-surface"
  >
    <p className="text-body-strong">{title}</p>
    {body !== undefined && <p className="text-caption text-text-2">{body}</p>}
  </div>
);

/** The editor mode of the shared viewer. Loaded in the browser only: it draws with WebGL. */
export const PanoramaEditor = ({
  tour,
  sceneId,
  selected,
  label,
  isPlacing,
  onPick,
  onItemSelected,
  onReady,
}: PanoramaEditorProps) => {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const editor = useRef<TourEditor | null>(null);
  const [hasWebgl] = useState(() => webglSupport().webgl2);
  const [shown, setShown] = useState<{ sceneId: string; status: PanoramaStatus }>();
  const status: PanoramaStatus = shown?.sceneId === sceneId ? shown.status : 'loading';
  const pick = useEffectEvent(onPick);
  const select = useEffectEvent(onItemSelected);
  const ready = useEffectEvent(onReady);
  const failed = useEffectEvent(() => {
    setShown({ sceneId, status: 'failed' });
  });

  useEffect(() => {
    if (!container.current || !hasWebgl) return undefined;
    const mounted = mountTourEditor(
      container.current,
      { lowMemory: false, reduceMotion: prefersReducedMotion() },
      {
        onPick: (direction) => {
          pick(direction);
        },
        onItemSelected: (item) => {
          select(item);
        },
        onSceneShown: (id) => {
          setShown({ sceneId: id, status: 'shown' });
        },
        onError: () => {
          failed();
        },
      },
    );
    editor.current = mounted;
    ready({ view: mounted.view, lookAt: mounted.lookAt });
    return () => {
      ready(null);
      editor.current = null;
      mounted.destroy();
    };
  }, [hasWebgl]);

  useEffect(() => {
    editor.current?.show(tour, sceneId, selected);
  }, [tour, sceneId, selected]);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-card bg-[#0b0a10]">
      <div
        ref={container}
        role="application"
        aria-label={label}
        aria-busy={status === 'loading' || undefined}
        className={cn('absolute inset-0', isPlacing && 'cursor-crosshair')}
      />
      {!hasWebgl && <Overlay title={t('dashboardTours.panorama.noWebgl')} />}
      {hasWebgl && status === 'loading' && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <LogoGrid size={40} isBlinking />
          <span className="sr-only">{t('dashboardTours.panorama.loading')}</span>
        </div>
      )}
      {hasWebgl && status === 'failed' && (
        <Overlay
          title={t('dashboardTours.panorama.failedTitle')}
          body={t('dashboardTours.panorama.failedBody')}
        />
      )}
    </div>
  );
};
