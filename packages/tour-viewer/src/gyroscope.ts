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
 * and room change; a drag ends it (the app hears `off`), a room change does not. A drag during the
 * short crossfade is not noticed, because the viewer has stopped following by then.
 */
export const followGyroscope = (
  plugin: GyroscopeControl,
  isChangingRoom: () => boolean,
  report: (state: GyroscopeState) => void,
) => {
  let isWanted = false;
  let pictures = 0;
  const giveUp = (state: 'unavailable' | 'denied') => {
    isWanted = false;
    report(state);
  };
  const end = () => {
    isWanted = false;
    report('off');
  };
  /** The viewer's own stop comes just before it shows the new picture; after a drag none follows. */
  const endUnlessPictureArrives = () => {
    const before = pictures;
    setTimeout(() => {
      if (pictures === before && isWanted && !plugin.isEnabled()) end();
    });
  };
  const start = () => {
    startFollowing(plugin, () => isWanted, giveUp);
  };
  plugin.addEventListener('gyroscope-updated', ({ gyroscopeEnabled }) => {
    if (gyroscopeEnabled) {
      // Switched off while the phone was asking: it is about to stop again, so say nothing.
      if (isWanted) report('on');
    } else if (isWanted && isChangingRoom()) endUnlessPictureArrives();
    else end();
  });
  return {
    set: (isOn: boolean) => {
      isWanted = isOn;
      if (isOn && plugin.isEnabled()) report('on');
      else if (isOn) start();
      else if (plugin.isEnabled()) plugin.stop();
      else report('off');
    },
    onPictureArrived: () => {
      pictures += 1;
    },
    onRoomChanged: () => {
      if (isWanted && !plugin.isEnabled()) start();
    },
  };
};
