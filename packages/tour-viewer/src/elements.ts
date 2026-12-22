import type { TourHotspot } from '@uplink/contracts';

const DOOR_SIZE = 96;
export const doorSize = { width: DOOR_SIZE, height: DOOR_SIZE };

const span = (className: string, text = '') => {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
};

/** A door: a pulsing ring with the next room's name under it. Text only, never markup. */
export const doorElement = (roomName: string): HTMLElement => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'uplink-door';
  button.setAttribute('aria-label', roomName);
  const name = span('uplink-door-name', roomName);
  name.dir = 'auto';
  button.append(span('uplink-door-ring'), name);
  return button;
};

export const hotspotElement = ({ title }: TourHotspot): HTMLElement => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'uplink-hotspot';
  button.setAttribute('aria-label', title);
  button.append(span('uplink-hotspot-dot'));
  return button;
};
