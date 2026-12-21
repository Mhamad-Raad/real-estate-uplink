import { describe, expect, it } from 'vitest';
import {
  MAX_BRIDGE_MESSAGE_LENGTH,
  encodeTourMessage,
  parseTourCommand,
  parseTourEvent,
  type TourCommand,
  type TourEvent,
} from '../src/index.ts';
import { sampleTour } from './sample-tour.ts';

const options = { lowMemory: false, reduceMotion: false } as const;

describe('tour commands', () => {
  const commands: TourCommand[] = [
    { type: 'load', tour: sampleTour(), options },
    { type: 'load', tour: sampleTour(), sceneId: 'garden', options },
    { type: 'goToScene', sceneId: 'kitchen' },
    { type: 'memoryWarning' },
  ];

  it.each(commands)('survive the trip: $type', (command) => {
    expect(parseTourCommand(encodeTourMessage(command))).toEqual({ ok: true, message: command });
  });

  it('reject a load with a broken tour', () => {
    const tour = { ...sampleTour(), startSceneId: 'attic' };
    const result = parseTourCommand(JSON.stringify({ type: 'load', tour, options }));
    expect(result).toMatchObject({ ok: false, reason: expect.stringContaining('attic') as string });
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

describe('tour events', () => {
  const events: TourEvent[] = [
    { type: 'ready' },
    { type: 'sceneChanged', sceneId: 'hall' },
    { type: 'hotspotTapped', sceneId: 'hall', hotspotId: 'heater' },
    { type: 'error', code: 'noWebgl' },
    { type: 'error', code: 'panorama', detail: 'Tile 3_4 failed' },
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
