// @vitest-environment jsdom
import { encodeTourMessage, parseTourEvent, type TourCommand } from '@uplink/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listen, post } from '../webview/bridge.ts';

const sent: string[] = [];
const events = () => sent.map((raw) => parseTourEvent(raw));

beforeEach(() => {
  sent.length = 0;
  window.ReactNativeWebView = {
    postMessage: (message) => {
      sent.push(message);
    },
  };
});

afterEach(() => {
  delete window.ReactNativeWebView;
  delete window.uplinkTour;
});

describe('post', () => {
  it('sends events to the app as bridge JSON', () => {
    post({ type: 'sceneChanged', sceneId: 'hall' });
    expect(events()).toEqual([{ ok: true, message: { type: 'sceneChanged', sceneId: 'hall' } }]);
  });

  it('does nothing outside the app', () => {
    delete window.ReactNativeWebView;
    expect(() => {
      post({ type: 'ready' });
    }).not.toThrow();
  });
});

describe('listen', () => {
  it('hands valid commands to the page', () => {
    const onCommand = vi.fn<(command: TourCommand) => void>();
    listen(onCommand);
    window.uplinkTour?.receive(encodeTourMessage({ type: 'goToScene', sceneId: 'kitchen' }));
    expect(onCommand).toHaveBeenCalledWith({ type: 'goToScene', sceneId: 'kitchen' });
    expect(sent).toEqual([]);
  });

  it.each(['not json', '{"type":"eval","code":"alert(1)"}', '{"type":"goToScene"}'])(
    'reports %j back to the app and does not run it',
    (raw) => {
      const onCommand = vi.fn<(command: TourCommand) => void>();
      listen(onCommand);
      window.uplinkTour?.receive(raw);
      expect(onCommand).not.toHaveBeenCalled();
      expect(events()).toEqual([
        {
          ok: true,
          message: { type: 'error', code: 'message', detail: expect.any(String) as string },
        },
      ]);
    },
  );

  it('keeps the reported detail within the bridge limit', () => {
    listen(() => undefined);
    const scenes = Array.from({ length: 80 }, (_, i) => ({ id: `room-${String(i)}` }));
    window.uplinkTour?.receive(JSON.stringify({ type: 'load', tour: { scenes } }));
    expect(events()[0]?.ok).toBe(true);
  });
});
