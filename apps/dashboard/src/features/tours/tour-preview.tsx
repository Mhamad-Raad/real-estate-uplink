'use client';

import '@uplink/tour-viewer/viewer.css';
import type { Tour } from '@uplink/contracts';
import { mountTourViewer, type TourViewer, webglSupport } from '@uplink/tour-viewer';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button, cn } from '@/ui';

const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * The tour as customers walk it: the same viewer the app's page runs, with working doors.
 * Loaded in the browser only, when the preview opens.
 */
export const TourPreview = ({ tour }: { readonly tour: Tour }) => {
  const { t } = useTranslation();
  const container = useRef<HTMLDivElement>(null);
  const viewer = useRef<TourViewer | null>(null);
  const [hasWebgl] = useState(() => webglSupport().webgl2);
  const [sceneId, setSceneId] = useState(tour.startSceneId);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    if (!container.current || !hasWebgl) return undefined;
    const mounted = mountTourViewer(
      container.current,
      { tour, options: { lowMemory: false, reduceMotion: prefersReducedMotion() } },
      {
        onSceneChanged: (id) => {
          setSceneId(id);
          setHasFailed(false);
        },
        onHotspotTapped: () => undefined,
        onError: () => {
          setHasFailed(true);
        },
      },
    );
    viewer.current = mounted;
    return () => {
      viewer.current = null;
      mounted.destroy();
    };
  }, [tour, hasWebgl]);

  const current = tour.scenes.find(({ id }) => id === sceneId);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="relative min-h-0 flex-1 overflow-hidden rounded-card bg-[#0b0a10]">
        <div
          ref={container}
          role="application"
          aria-label={t('dashboardTours.panorama.label', { room: current?.name ?? '' })}
          className="absolute inset-0"
        />
        {(!hasWebgl || hasFailed) && (
          <p
            role="status"
            className="absolute inset-x-4 bottom-4 rounded-card bg-scrim p-4 text-body-strong text-text"
          >
            {t(
              hasWebgl ? 'dashboardTours.panorama.failedTitle' : 'dashboardTours.panorama.noWebgl',
            )}
          </p>
        )}
      </div>
      <ul className="flex gap-2 overflow-x-auto pb-1">
        {tour.scenes.map((scene) => (
          <li key={scene.id}>
            <Button
              variant={scene.id === sceneId ? 'primary' : 'secondary'}
              aria-current={scene.id === sceneId || undefined}
              className={cn('whitespace-nowrap')}
              onClick={() => {
                viewer.current?.goToScene(scene.id);
                setSceneId(scene.id);
              }}
            >
              <span dir="auto">{scene.name}</span>
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
};
