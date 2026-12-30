type Event = { readonly data?: { readonly closing: boolean } };
type Listener = (event: Event) => void;

/** One screen's place in a native stack, as far as leaving it goes, for tests to move. */
export const mockScreen = () => {
  const listeners = new Map<string, Set<Listener>>();
  let isInFront = true;
  const emit = (type: string, event: Event = {}) => {
    [...(listeners.get(type) ?? [])].forEach((listener) => {
      listener(event);
    });
  };
  return {
    navigation: {
      isFocused: () => isInFront,
      addListener: (type: string, listener: Listener) => {
        const all = listeners.get(type) ?? new Set();
        listeners.set(type, all.add(listener));
        return () => {
          all.delete(listener);
        };
      },
    },
    /** Another screen is in front now, but the event that says so has not come yet. */
    loseFront: () => {
      isInFront = false;
    },
    /** Another screen opened over this one, which stays mounted. */
    cover: () => {
      isInFront = false;
      emit('blur');
    },
    /** The visitor came back to this screen. */
    uncover: () => {
      isInFront = true;
      emit('focus');
    },
    /** A swipe back began. The screen is still in front until the swipe ends. */
    startSwipeBack: () => {
      emit('transitionStart', { data: { closing: true } });
    },
    /** The screen's own way in began. */
    startOpening: () => {
      emit('transitionStart', { data: { closing: false } });
    },
  };
};
