import type { GyroscopePlugin } from '@photo-sphere-viewer/gyroscope-plugin';
import type { GyroscopeState } from '@uplink/contracts';

type GyroscopeControl = Pick<
  GyroscopePlugin,
  'isSupported' | 'isEnabled' | 'start' | 'stop' | 'addEventListener'
>;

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
  const start = () => {
    plugin.isSupported().then(
      (isSupported) => {
        if (!isWanted) return;
        if (!isSupported) {
          isWanted = false;
          report('unavailable');
          return;
        }
        // Rejected when the visitor refused motion access (iOS asks once per page).
        plugin.start().catch(() => {
          isWanted = false;
          report('denied');
        });
      },
      () => {
        isWanted = false;
        report('unavailable');
      },
    );
  };
  plugin.addEventListener('gyroscope-updated', ({ gyroscopeEnabled }) => {
    if (gyroscopeEnabled) report('on');
    else if (!isWanted || !isChangingRoom()) {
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
