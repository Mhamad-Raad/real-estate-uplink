import { runInNewContext } from 'node:vm';
import { parseTourCommand } from '@uplink/contracts';
import { commandScript, isViewerPage, viewerPageUrl } from './command-script';

/** Runs the script against a fake page and returns what the page received. */
const receivedBy = (script: string) => {
  const received: string[] = [];
  const page = { uplinkTour: { receive: (raw: string) => received.push(raw) } };
  runInNewContext(script, { window: page });
  return received;
};

describe('commandScript', () => {
  it('hands the page exactly the JSON of the command', () => {
    const [raw] = receivedBy(commandScript({ type: 'goToScene', sceneId: 'room-2' }));
    expect(raw && parseTourCommand(raw)).toEqual({
      ok: true,
      message: { type: 'goToScene', sceneId: 'room-2' },
    });
  });

  it('keeps quotes, line separators and script tags as text', () => {
    const tour = {
      startSceneId: 'a',
      scenes: [
        {
          id: 'a',
          name: `"); alert(1); ("\u2028</script>\u2029x`,
          initialView: { yaw: 0, pitch: 0 },
          tiles: {
            baseUrl: 'https://m.example.com/a.jpg',
            tilesUrl: 'https://m.example.com/a',
            levels: [{ width: 4096, cols: 8, rows: 4 }],
          },
          links: [],
          hotspots: [],
        },
      ],
    };
    const options = { lowMemory: false, reduceMotion: false } as const;
    const [raw] = receivedBy(commandScript({ type: 'load', tour, locale: 'ckb', options }));
    const result = raw === undefined ? undefined : parseTourCommand(raw);
    expect(
      result?.ok && result.message.type === 'load' && result.message.tour.scenes[0]?.name,
    ).toBe(tour.scenes[0]?.name);
  });

  it('does nothing before the page is ready', () => {
    expect(() => {
      runInNewContext(commandScript({ type: 'memoryWarning' }), { window: {} });
    }).not.toThrow();
  });
});

const PAGE = 'https://media.example.com/';

describe('viewerPageUrl', () => {
  const room = (id: string, host: string) => ({
    id,
    name: id,
    initialView: { yaw: 0, pitch: 0 },
    tiles: {
      baseUrl: `${host}/${id}/base.jpg`,
      tilesUrl: `${host}/${id}/tiles`,
      levels: [{ width: 4096, cols: 8, rows: 4 }],
    },
    links: [],
    hotspots: [],
  });

  it('is the media host of the start room', () => {
    const tour = {
      startSceneId: 'b',
      scenes: [room('a', 'https://old.example.com'), room('b', 'http://127.0.0.1:8790')],
    };
    expect(viewerPageUrl(tour)).toBe('http://127.0.0.1:8790/');
  });

  it('is about:blank, never an origin made from it, when the start room has no web address', () => {
    const tour = { startSceneId: 'a', scenes: [room('a', 'about:blank')] };
    expect(viewerPageUrl(tour)).toBe('about:blank');
  });
});

describe('isViewerPage', () => {
  it.each([PAGE, 'about:blank'])('allows %s', (url) => {
    expect(isViewerPage(url, PAGE)).toBe(true);
  });

  it.each([
    'https://example.com',
    'https://media.example.com/other',
    'http://localhost:8790/room-1/base.jpg',
    'file:///etc/hosts',
    'javascript:alert(1)',
    'https://media.example.com.evil.test/',
    'intent://scan/#Intent;scheme=zxing;end',
    'tel:+9647000000000',
  ])('refuses %s', (url) => {
    expect(isViewerPage(url, PAGE)).toBe(false);
  });
});
