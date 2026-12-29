import type { GyroscopePlugin } from '@photo-sphere-viewer/gyroscope-plugin';
import type { GyroscopeState } from '@uplink/contracts';

type GyroscopeControl = Pick<
  GyroscopePlugin,
  'isSupported' | 'isEnabled' | 'start' | 'stop' | 'addEventListener'
>;

/** Checks for a sensor, asks for access, and starts, unless the visitor changed their mind. */
const startFollowing = (
  plugin: GyroscopeControl,
  isWanted: () => boolean,
  giveUp: (state: 'unavailable' | 'denied') => void,
) => {
  plugin.isSupported().then(
    (isSupported) => {
      if (!isWanted()) return;
      if (!isSupported) {
        giveUp('unavailable');
        return;
      }
      // Rejected when the visitor refused motion access (iOS asks once per page).
      plugin.start().then(
        () => {
          // Switched off while the phone was still asking.
          if (!isWanted()) plugin.stop();
        },
        () => {
          giveUp('denied');
        },
      );
    },
    () => {
      giveUp('unavailable');
    },
  );
};

/**
 * The visitor's wish to follow the phone's movement. The viewer stops following on every drag
 * and room change; a drag ends it (the app hears `off`), a room change does not.
 */
export const followGyroscope = (
  plugin: GyroscopeControl,
  isChangingRoom: () => boolean,
  report: (state: GyroscopeState) => void,
) => {
  let isWanted = false;
  const giveUp = (state: 'unavailable' | 'denied') => {
    isWanted = false;
    report(state);
  };
  const start = () => {
    startFollowing(plugin, () => isWanted, giveUp);
  };
  plugin.addEventListener('gyroscope-updated', ({ gyroscopeEnabled }) => {
    if (gyroscopeEnabled) {
      // Switched off while the phone was asking: it is about to stop again, so say nothing.
      if (isWanted) report('on');
    } else if (!isWanted || !isChangingRoom()) {
      isWanted = false;
      report('off');
    }
  });
  return {
    set: (isOn: boolean) => {
      isWanted = isOn;
      if (isOn && plugin.isEnabled()) report('on');
      else if (isOn) start();
      else if (plugin.isEnabled()) plugin.stop();
      else report('off');
    },
    onRoomChanged: () => {
      if (isWanted && !plugin.isEnabled()) start();
    },
  };
};
