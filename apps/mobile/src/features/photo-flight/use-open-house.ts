import type { Photo } from '@uplink/contracts';
import { useRouter } from 'expo-router';
import { useCallback, type ComponentRef, type RefObject } from 'react';
import { Dimensions, type View } from 'react-native';
import type { SharedValue } from 'react-native-reanimated';
import { useReduceMotion } from '@/lib/reduce-motion';
import { useScreenNavigation, type ScreenNavigation } from '@/lib/use-on-leave';
import { isOnScreen, type Rect } from './flight-path';
import { startFlight } from './flight-store';

/** All a transition needs from a view on a card. */
type ViewRef = RefObject<Pick<ComponentRef<typeof View>, 'measureInWindow'> | null>;

/** A card's place in a sideways row, which knows where it is better than a measurement does. */
export type RowCell = {
  readonly ref: ViewRef;
  /** The cell's left edge on the screen. */
  readonly screenX: () => number;
  /** How far the photo lags behind its card, in a row that moves its photos. */
  readonly photoShift?: SharedValue<number> | undefined;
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

/** If a house never opens, its cards work again after this long. */
const LONGEST_OPENING = 1000;

/** The screens that are opening a house now. */
const opening = new WeakSet<ScreenNavigation>();

/**
 * Whether a tap on this screen may open a house. A second quick tap, on any card, may not: the
 * router opens screens a moment after it is asked, so until then the screen still counts as in front.
 */
const claimOpening = (navigation: ScreenNavigation) => {
  if (opening.has(navigation) || !navigation.isFocused()) return false;
  opening.add(navigation);
  const release = () => {
    opening.delete(navigation);
    stopWaiting();
    clearTimeout(timer);
  };
  const stopWaiting = navigation.addListener('blur', release);
  const timer = setTimeout(release, LONGEST_OPENING);
  return true;
};

/** Opens a house page. With the card's photo, the photo flies to its place at the top of the page. */
export const useOpenHouse = () => {
  const router = useRouter();
  const navigation = useScreenNavigation();
  const isStill = useReduceMotion();
  return useCallback(
    (code: string, card?: PhotoOnCard) => {
      if (!claimOpening(navigation)) return;
      if (card && !isStill) {
        measure(card, (from) => {
          if (!isOnScreen(from, Dimensions.get('window'))) return;
          startFlight({ code, photo: card.photo, corner: card.corner, from });
        });
      }
      router.push({ pathname: '/house/[code]', params: { code } });
    },
    [isStill, navigation, router],
  );
};
