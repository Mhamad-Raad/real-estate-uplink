import {
  encodeTourMessage,
  parseTourCommand,
  type TourCommand,
  type TourEvent,
} from '@uplink/contracts';

type NativeBridge = { readonly postMessage: (message: string) => void };

declare global {
  // Window is an interface in the DOM types, so it is extended the same way.
  // eslint-disable-next-line @typescript-eslint/consistent-type-definitions
  interface Window {
    ReactNativeWebView?: NativeBridge;
    uplinkTour?: { readonly receive: (raw: string) => void };
  }
}

export const post = (event: TourEvent) => {
  window.ReactNativeWebView?.postMessage(encodeTourMessage(event));
};

/** The app calls `window.uplinkTour.receive(json)`. Anything that does not parse is reported back. */
export const listen = (onCommand: (command: TourCommand) => void) => {
  window.uplinkTour = {
    receive: (raw) => {
      const result = parseTourCommand(raw);
      if (result.ok) onCommand(result.message);
      else post({ type: 'error', code: 'message', detail: result.reason.slice(0, 500) });
    },
  };
};
