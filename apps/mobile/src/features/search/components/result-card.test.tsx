import { fireEvent, screen } from '@testing-library/react-native';
import { useListing } from '@uplink/api-client';
import { storage } from '@/lib/storage';
import { mockGestures } from '../tests/mocks';
import { renderScreen } from '../tests/render';
import { ResultCard } from './result-card';
import { mockScreen } from '@/lib/tests/navigation';

const mockStack = mockScreen();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn() }),
  useNavigation: () => mockStack.navigation,
}));
jest.mock('expo-network', () => ({ useNetworkState: () => ({}) }));
jest.mock('react-native-gesture-handler', () => mockGestures());

const LoadedCard = () => {
  const { data } = useListing('UPL-0002');
  return data ? <ResultCard card={data} /> : null;
};

beforeEach(() => {
  storage.clearAll();
});

it('keeps its heart in the list of saved houses on the phone', async () => {
  await renderScreen(<LoadedCard />);
  await screen.findByLabelText('Save this house');
  await fireEvent.press(screen.getByLabelText('Save this house'));
  expect(storage.getString('saved-houses')).toContain('UPL-0002');
  await fireEvent.press(screen.getByLabelText('Remove from saved'));
  expect(storage.getString('saved-houses')).not.toContain('UPL-0002');
});
