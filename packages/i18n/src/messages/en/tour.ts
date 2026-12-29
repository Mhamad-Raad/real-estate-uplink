import type { LocaleMessages } from '../locale-messages.ts';
import type { tour as source } from '../ckb/tour.ts';

export const tour = {
  tour: {
    label: '360° tour. Drag to look around.',
    unsupported: 'This phone cannot show the 360° tour.',
    unsupportedBody: 'Here are the photos of the house instead.',
    title: '360° tour',
    loading: 'Opening the tour',
    notFoundTitle: 'We could not find this tour',
    notFoundBody: 'The house may have been sold, have no tour yet, or the code is wrong.',
    rooms: 'Rooms',
    roomsTitle: 'Choose a room',
    currentRoom: 'You are here',
    info: 'About this tour',
    tipDrag: 'Drag to look around.',
    tipDoor: 'Tap a door to walk into the next room.',
    tipPoint: 'Tap a dot to learn more.',
    ask: 'Ask about this house',
    sample: 'Sample tour. The rooms are made up.',
    gyroscope: 'Look around by moving your phone',
    gyroscopeHint: 'Move your phone to look around',
    gyroscopeDenied: 'Motion access is off. You can still drag to look around.',
    gyroscopeUnavailable: 'This phone cannot follow movement. Drag to look around.',
    lowMemory: 'Showing lighter pictures to save memory.',
    photo: 'House photo',
  },
} as const satisfies LocaleMessages<typeof source, 'en'>;
