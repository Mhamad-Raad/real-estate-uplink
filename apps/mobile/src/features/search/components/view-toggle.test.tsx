import { screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { mockGestures } from '../tests/mocks';
import { renderScreen } from '../tests/render';
import type { ResultsView } from '../filter-store';
import { MAP_CREDIT_SPACE, ViewToggle } from './view-toggle';

jest.mock('react-native-gesture-handler', () => mockGestures());

const bottomOver = async (view: ResultsView) => {
  const rendered = await renderScreen(<ViewToggle view={view} onChange={jest.fn()} />);
  const style = StyleSheet.flatten(screen.getByTestId('results-view-toggle').props.style) as {
    bottom?: number;
  };
  await rendered.unmount();
  return style.bottom ?? 0;
};

it('rises above the map credit on the map, so the credit stays readable', async () => {
  const overList = await bottomOver('list');
  expect(await bottomOver('map')).toBe(overList + MAP_CREDIT_SPACE);
});
