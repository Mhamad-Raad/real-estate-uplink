// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mountTourEditor } from '../src/editor.ts';
import { FakeViewer } from './fake-viewer.ts';
import { sampleTour } from './sample-tour.ts';

// Filled below: the fake is built on the library itself, so it cannot be made inside the mock.
const fake = vi.hoisted(() => ({ Viewer: undefined as typeof FakeViewer | undefined }));
vi.mock('@photo-sphere-viewer/core', async (importActual) => ({
  ...(await importActual<object>()),
  get Viewer() {
    return fake.Viewer;
  },
}));
// Markers draw into the panorama, which tests do not have.
vi.mock('@photo-sphere-viewer/markers-plugin', async () => {
  const { AbstractPlugin } = await import('@photo-sphere-viewer/core');
  class MarkersPlugin extends AbstractPlugin {
    static override readonly id = 'markers';
    setMarkers = () => undefined;
    clearMarkers = () => undefined;
  }
  return { MarkersPlugin };
});

fake.Viewer = FakeViewer;

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const mount = () => {
  const heard = { shown: [] as string[], errors: [] as string[] };
  const container = document.createElement('div');
  document.body.append(container);
  const editor = mountTourEditor(
    container,
    { lowMemory: false, reduceMotion: true },
    {
      onPick: () => undefined,
      onItemSelected: () => undefined,
      onSceneShown: (id) => heard.shown.push(id),
      onError: (code) => heard.errors.push(code),
    },
  );
  const viewer = FakeViewer.latest;
  if (!viewer) throw new Error('No viewer was made.');
  return { editor, viewer, heard };
};

beforeEach(() => {
  FakeViewer.inFlight.clear();
});

afterEach(() => {
  document.body.replaceChildren();
});

describe('mountTourEditor', () => {
  it('shows the first room after a mount, an unmount and a mount again', async () => {
    const first = mount();
    first.editor.show(sampleTour, 'hall');
    first.editor.destroy();
    const second = mount();
    second.editor.show(sampleTour, 'hall');
    await settle();
    second.viewer.loads.at(-1)?.arrive();
    await settle();
    expect(second.heard).toEqual({ shown: ['hall'], errors: [] });
    expect(first.heard).toEqual({ shown: [], errors: [] });
    // One request that ended with the first editor's, and one of its own.
    expect(second.viewer.loads).toHaveLength(2);
  });

  it('shows a room opened again before it had arrived the first time', async () => {
    const { editor, viewer, heard } = mount();
    editor.show(sampleTour, 'hall');
    editor.show(sampleTour, 'kitchen');
    editor.show(sampleTour, 'hall');
    await settle();
    viewer.loads.at(-1)?.arrive();
    await settle();
    expect(heard).toEqual({ shown: ['hall'], errors: [] });
  });

  it('asks for nothing more once it is gone', async () => {
    const { editor, viewer, heard } = mount();
    editor.show(sampleTour, 'hall');
    editor.destroy();
    await settle();
    expect(viewer.loads).toHaveLength(1);
    expect(heard).toEqual({ shown: [], errors: [] });
  });

  it('says once that a room failed, and does not ask again', async () => {
    const { editor, viewer, heard } = mount();
    editor.show(sampleTour, 'hall');
    viewer.loads[0]?.fail(new Error('404'));
    await settle();
    expect(viewer.loads).toHaveLength(1);
    expect(heard).toEqual({ shown: [], errors: ['panorama'] });
  });
});
