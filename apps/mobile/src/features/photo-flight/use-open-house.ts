import type { Photo } from '@uplink/contracts';
import { useRouter } from 'expo-router';
import { useCallback, type ComponentRef, type RefObject } from 'react';
import { Dimensions, type View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { useReduceMotion } from '@/lib/reduce-motion';
import { isOnScreen, type Rect } from './flight-path';
import { startFlight } from './flight-store';

/** All a transition needs from a view on a card. */
type ViewRef = RefObject<Pick<ComponentRef<typeof View>, 'measureInWindow'> | null>;

/** A card's place in a sideways row, which knows where it is better than a measurement does. */
export type RowCell = {
  readonly ref: ViewRef;
  /** The cell's left edge on the screen. */
  readonly screenX: () => number;
  /** How far the photo lags behind its card. */
  readonly photoShift: SharedValue<number>;
};

type PhotoOnCard = {
  readonly photo: Photo;
  readonly corner: number;
  readonly frame: ViewRef;
  readonly cell?: RowCell | undefined;
};

/**
 * Where the photo is on the screen. In a right-to-left row iOS measures from the wrong end (its
 * scroll state is mirrored, its layout is not), so there only the place inside the cell is measured.
 */
const measure = ({ frame, cell }: PhotoOnCard, onRect: (rect: Rect) => void) => {
  frame.current?.measureInWindow((x, y, width, height) => {
    if (!cell) {
      onRect({ x, y, width, height });
      return;
    }
    cell.ref.current?.measureInWindow((cellX) => {
      onRect({ x: cell.screenX() + x - cellX, y, width, height });
    });
  });
};

/** Opens a house page. With the card's photo, the photo flies to its place at the top of the page. */
export const useOpenHouse = () => {
  const router = useRouter();
  const isStill = useReduceMotion();
  return useCallback(
    (code: string, card?: PhotoOnCard) => {
      if (card && !isStill) {
        measure(card, (from) => {
          if (!isOnScreen(from, Dimensions.get('window'))) return;
          startFlight({ code, photo: card.photo, corner: card.corner, from });
        });
      }
      router.push({ pathname: '/house/[code]', params: { code } });
    },
    [isStill, router],
  );
};
