import type { ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

/** The router calls a screen makes, for tests to check. */
export const mockRouterCalls = () => ({
  push: jest.fn(),
  back: jest.fn(),
  replace: jest.fn(),
  dismissTo: jest.fn(),
  canGoBack: jest.fn(() => true),
});

/** Gestures are native; the slider only needs its parts to exist. */
export const mockGestures = () => ({
  GestureDetector: ({ children }: { readonly children: ReactNode }) => children,
  usePanGesture: () => ({}),
});

type StubPin = { readonly id: string };
type StubMapProps = {
  readonly pins: readonly StubPin[];
  readonly selectedId: string | undefined;
  readonly onSelect: (id: string | undefined) => void;
  readonly start?: { readonly zoom: number } | undefined;
  readonly onMove?: (shown: [number, number, number, number]) => void;
};

/** What the map shows once a test drags it with `stub-map-drag`: a corner of Slemani. */
export const mockDraggedTo: { shown: [number, number, number, number] } = {
  shown: [45.4, 35.55, 45.45, 35.6],
};

/** The map draws natively; this stand-in shows one button per pin it was given
 * and one that drags it. */
export const MockCityMap = ({ pins, selectedId, onSelect, start, onMove }: StubMapProps) => (
  <View testID="stub-map">
    <Text testID="stub-map-count">{String(pins.length)}</Text>
    <Text testID="stub-map-selected">{selectedId ?? ''}</Text>
    <Text testID="stub-map-start">{start === undefined ? 'city' : 'part'}</Text>
    <Pressable testID="stub-map-drag" onPress={() => onMove?.(mockDraggedTo.shown)} />
    {pins.map((pin) => (
      <Pressable
        key={pin.id}
        testID={`pin-${pin.id}`}
        onPress={() => {
          onSelect(pin.id);
        }}
      />
    ))}
  </View>
);

/** Online unless a test says otherwise. */
export const mockNetwork = { isConnected: true, isInternetReachable: true };
export const mockNetworkModule = () => ({ useNetworkState: () => mockNetwork });
