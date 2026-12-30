import { describe, expect, it } from 'vitest';
import type { VirtualTourLink } from '@photo-sphere-viewer/virtual-tour-plugin';
import { TRANSITION_MS, transitionFor, zoomsThrough } from '../src/transition.ts';
import { sampleTour } from './sample-tour.ts';

const door: VirtualTourLink = { nodeId: 'kitchen', position: { yaw: 2, pitch: -0.1 } };
const kitchen = { id: 'kitchen' };
const kitchenStart = sampleTour.scenes.find(({ id }) => id === 'kitchen')?.initialView;

describe('transitionFor', () => {
  it('crossfades through a door and keeps facing the way the visitor walked', () => {
    const transition = transitionFor(sampleTour, { reduceMotion: false });
    expect(transition(kitchen, undefined, door)).toEqual({
      showLoader: false,
      effect: 'fade',
      speed: TRANSITION_MS,
      rotation: true,
    });
  });

  it('does not turn the view with Reduce Motion on', () => {
    const transition = transitionFor(sampleTour, { reduceMotion: true });
    expect(transition(kitchen, undefined, door)).toMatchObject({ effect: 'fade', rotation: false });
  });

  it('opens a room asked for by the app at its start view', () => {
    const transition = transitionFor(sampleTour, { reduceMotion: false });
    expect(kitchenStart).toBeDefined();
    expect(transition(kitchen)).toMatchObject({ rotation: false, rotateTo: kitchenStart });
  });

  it('leaves the view alone for a room the tour does not know', () => {
    const transition = transitionFor(sampleTour, { reduceMotion: false });
    expect(transition({ id: 'attic' })).not.toHaveProperty('rotateTo');
  });

  it('leaves the zoom to the door when it zooms, and holds it still otherwise', () => {
    const transition = transitionFor(sampleTour, { reduceMotion: false });
    const options = transition(kitchen, undefined, door, true);
    expect(options).toMatchObject({ effect: 'fade', rotation: true, speed: TRANSITION_MS });
    // The viewer fills in a zoom to hold unless the key is there and empty.
    expect(Object.entries(options)).toContainEqual(['zoomTo', undefined]);
    expect(transition(kitchen, undefined, door)).not.toHaveProperty('zoomTo');
  });
});

describe('zoomsThrough', () => {
  const options = { reduceMotion: false, lowMemory: false };

  it('zooms through a door only', () => {
    expect(zoomsThrough(door, options)).toBe(true);
    expect(zoomsThrough(undefined, options)).toBe(false);
  });

  it('does not zoom with Reduce Motion or small tiles', () => {
    expect(zoomsThrough(door, { ...options, reduceMotion: true })).toBe(false);
    expect(zoomsThrough(door, { ...options, lowMemory: true })).toBe(false);
  });
});
