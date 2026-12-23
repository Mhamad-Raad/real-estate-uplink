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
};

/** The map draws natively; this stand-in shows one button per pin it was given. */
export const MockCityMap = ({ pins, selectedId, onSelect }: StubMapProps) => (
  <View testID="stub-map">
    <Text testID="stub-map-count">{String(pins.length)}</Text>
    <Text testID="stub-map-selected">{selectedId ?? ''}</Text>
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
