import type { TourHotspot } from '@uplink/contracts';

const DOOR_SIZE = 96;
export const doorSize = { width: DOOR_SIZE, height: DOOR_SIZE };

const span = (className: string, text = '') => {
  const element = document.createElement('span');
  element.className = className;
  element.textContent = text;
  return element;
};

/**
 * A door: a pulsing ring with an arrow pointing in, and the next room's name under it. Text only,
 * never markup. The arrow points forward (up), so it needs no mirroring.
 */
export const doorElement = (roomName: string, sceneId?: string): HTMLElement => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'uplink-door';
  if (sceneId !== undefined) button.dataset.sceneId = sceneId;
  button.setAttribute('aria-label', roomName);
  const ring = span('uplink-door-ring');
  ring.append(span('uplink-door-arrow'));
  const name = span('uplink-door-name', roomName);
  name.dir = 'auto';
  button.append(ring, name);
  return button;
};

/** The room behind the door an element belongs to, if it is part of a door that opens. */
export const doorSceneId = (element: Element | undefined) =>
  element?.closest<HTMLElement>('.uplink-door')?.dataset.sceneId;

export const hotspotElement = ({ title }: TourHotspot): HTMLElement => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'uplink-hotspot';
  button.setAttribute('aria-label', title);
  button.append(span('uplink-hotspot-dot'));
  return button;
};
