import { describe, expect, it } from 'vitest';
import {
  LOCAL_FILE_MAX_LENGTH,
  MAX_BRIDGE_MESSAGE_LENGTH,
  encodeTourMessage,
  parseTourCommand,
  parseTourEvent,
  type TourCommand,
  type TourEvent,
} from '../src/index.ts';
import { largestTour } from './largest-tour.ts';
import { sampleTour } from './sample-tour.ts';

const options = { lowMemory: false, reduceMotion: false } as const;
const JPEG = 'data:image/jpeg;base64,/9j/4AAQSkZJRg==';
const locale = 'ckb';

describe('tour commands', () => {
  const commands: TourCommand[] = [
    { type: 'load', tour: sampleTour(), locale, options },
    { type: 'load', tour: sampleTour(), sceneId: 'garden', locale: 'en', options },
    { type: 'goToScene', sceneId: 'kitchen' },
    { type: 'memoryWarning' },
    { type: 'localFile', url: 'https://media.example.com/a/base.jpg', data: JPEG },
    { type: 'gyroscope', isOn: true },
  ];

  it.each(commands)('survive the trip: $type', (command) => {
    expect(parseTourCommand(encodeTourMessage(command))).toEqual({ ok: true, message: command });
  });

  it('reject a load with a broken tour', () => {
    const tour = { ...sampleTour(), startSceneId: 'attic' };
    const result = parseTourCommand(JSON.stringify({ type: 'load', tour, locale, options }));
    expect(result).toMatchObject({ ok: false, reason: expect.stringContaining('attic') as string });
  });

  it('reject a load that opens a room the tour does not have', () => {
    const load = { type: 'load', tour: sampleTour(), sceneId: 'attic', locale, options };
    expect(parseTourCommand(JSON.stringify(load))).toMatchObject({
      ok: false,
      reason: expect.stringContaining('sceneId') as string,
    });
  });

  it('reject a load without a known language', () => {
    for (const language of [undefined, 'ku', 'fr']) {
      const load = { type: 'load', tour: sampleTour(), locale: language, options };
      expect(parseTourCommand(JSON.stringify(load)).ok, String(language)).toBe(false);
    }
  });

  it('accept the largest valid tour, which still fits in one message', () => {
    const load: TourCommand = { type: 'load', tour: largestTour(), locale, options };
    const raw = encodeTourMessage(load);
    expect(raw.length).toBeGreaterThan(500_000);
    expect(raw.length).toBeLessThanOrEqual(MAX_BRIDGE_MESSAGE_LENGTH);
    expect(parseTourCommand(raw).ok).toBe(true);
  });

  it('reject an event sent the wrong way', () => {
    expect(parseTourCommand(encodeTourMessage({ type: 'ready' })).ok).toBe(false);
  });

  it('reject unknown types and missing fields', () => {
    expect(parseTourCommand('{"type":"eval","code":"1"}').ok).toBe(false);
    expect(parseTourCommand('{"type":"goToScene"}').ok).toBe(false);
    expect(parseTourCommand('{"type":"load","tour":{}}').ok).toBe(false);
  });
});

describe('local files', () => {
  const localFile = (url: string, data: string) =>
    parseTourCommand(JSON.stringify({ type: 'localFile', url, data }));
  const url = 'https://samples.uplink.invalid/tours/UPL-0001/hall/base.jpg';

  it('accept a base64 JPEG for an https media URL', () => {
    expect(localFile(url, JPEG).ok).toBe(true);
  });

  it.each([
    ['another type', 'data:image/svg+xml;base64,PHN2Zz4='],
    ['HTML', 'data:text/html;base64,PHNjcmlwdD4='],
    ['plain text', 'data:image/jpeg,<script>'],
    ['a parameter', 'data:image/jpeg;charset=utf-8;base64,/9j/'],
    ['a quote', `data:image/jpeg;base64,/9j/'+alert(1)+'`],
    ['broken padding', 'data:image/jpeg;base64,/9j/4A='],
    ['a link instead of data', 'https://media.example.com/a.jpg'],
  ])('reject %s', (_name, data) => {
    expect(localFile(url, data).ok).toBe(false);
  });

  it('reject a file that is too large', () => {
    const data = `data:image/jpeg;base64,${'A'.repeat(LOCAL_FILE_MAX_LENGTH)}`;
    expect(localFile(url, data).ok).toBe(false);
  });

  it.each(['http://media.example.com/a.jpg', 'file:///etc/hosts', 'javascript:alert(1)'])(
    'reject the URL %s',
    (bad) => {
      expect(localFile(bad, JPEG).ok).toBe(false);
    },
  );
});

describe('tour events', () => {
  const events: TourEvent[] = [
    { type: 'ready' },
    { type: 'sceneChanging', sceneId: 'kitchen' },
    { type: 'sceneChanged', sceneId: 'hall' },
    { type: 'hotspotTapped', sceneId: 'hall', hotspotId: 'heater' },
    { type: 'error', code: 'noWebgl' },
    { type: 'error', code: 'contextLost' },
    { type: 'error', code: 'panorama', detail: 'Tile 3_4 failed' },
    { type: 'gyroscope', state: 'denied' },
  ];

  it.each(events)('survive the trip: $type', (event) => {
    expect(parseTourEvent(encodeTourMessage(event))).toEqual({ ok: true, message: event });
  });

  it('reject an unknown error code and a long detail', () => {
    expect(parseTourEvent('{"type":"error","code":"boom"}').ok).toBe(false);
    const detail = 'x'.repeat(501);
    expect(parseTourEvent(JSON.stringify({ type: 'error', code: 'viewer', detail })).ok).toBe(
      false,
    );
  });
});

describe('parsing', () => {
  it.each(['', 'not json', '{"type":', 'null', '42', '[]'])('rejects %j', (raw) => {
    expect(parseTourEvent(raw).ok).toBe(false);
  });

  it('says when the text is not JSON', () => {
    expect(parseTourEvent('{')).toEqual({ ok: false, reason: 'The message is not JSON.' });
  });

  it('rejects very long messages before reading them', () => {
    const raw = `{"type":"ready","pad":"${'x'.repeat(MAX_BRIDGE_MESSAGE_LENGTH)}"}`;
    expect(parseTourEvent(raw)).toEqual({ ok: false, reason: 'The message is too long.' });
  });

  it('drops fields it does not know', () => {
    expect(parseTourEvent('{"type":"ready","extra":"<script>"}')).toEqual({
      ok: true,
      message: { type: 'ready' },
    });
  });
});
