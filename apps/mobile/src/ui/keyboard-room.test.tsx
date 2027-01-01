import { act, render, screen } from '@testing-library/react-native';
import {
  Keyboard,
  Platform,
  Text,
  View,
  type HostInstance,
  type KeyboardEvent,
} from 'react-native';
import { KeyboardRoom } from './keyboard-room';

type Listener = (event: KeyboardEvent) => void;

const listeners = new Map<string, Listener>();
const shownAt = (screenY: number): KeyboardEvent => ({
  duration: 0,
  easing: 'keyboard',
  endCoordinates: { screenX: 0, screenY, width: 360, height: 640 - screenY },
});

const send = (name: string, event: KeyboardEvent) =>
  act(() => {
    listeners.get(name)?.(event);
  });

describe('KeyboardRoom', () => {
  beforeEach(() => {
    listeners.clear();
    jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
      listeners.set(name, listener);
      return { remove: () => listeners.delete(name) };
    });
    jest.spyOn(View.prototype, 'measureInWindow').mockImplementation((...args) => {
      const [callback] = args as Parameters<HostInstance['measureInWindow']>;
      callback(0, 60, 360, 500);
    });
  });
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('gives Android the height the keyboard covers, and takes it back', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await render(
      <KeyboardRoom>
        <Text>form</Text>
      </KeyboardRoom>,
    );
    const room = screen.getByTestId('keyboard-room');
    expect(room).toHaveStyle({ paddingBottom: 0 });
    await send('keyboardDidShow', shownAt(360));
    expect(room).toHaveStyle({ paddingBottom: 200 });
    await send('keyboardDidHide', shownAt(640));
    expect(room).toHaveStyle({ paddingBottom: 0 });
  });

  it('asks for nothing when the keyboard ends below it', async () => {
    jest.replaceProperty(Platform, 'OS', 'android');
    await render(
      <KeyboardRoom>
        <Text>form</Text>
      </KeyboardRoom>,
    );
    await send('keyboardDidShow', shownAt(600));
    expect(screen.getByTestId('keyboard-room')).toHaveStyle({ paddingBottom: 0 });
  });

  it('adds nothing on iOS, where scroll views make the room themselves', async () => {
    await render(
      <KeyboardRoom>
        <Text>form</Text>
      </KeyboardRoom>,
    );
    expect(screen.getByText('form')).toBeTruthy();
    expect(screen.queryByTestId('keyboard-room')).toBeNull();
  });
});
