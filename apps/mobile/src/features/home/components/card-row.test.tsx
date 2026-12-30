import type { ListingCard } from '@uplink/contracts';
import { sampleAreaId } from '@uplink/contracts/samples';
import { render, screen } from '@testing-library/react-native';
import { Dimensions, I18nManager, Text } from 'react-native';
import type { RowCell } from '@/features/photo-flight';
import { PARALLAX_REACH } from '@/ui';
import { sampleApiForTests } from '../../search/tests/render';
import { ROW_GAP } from '../row-motion';
import { CardRow } from './card-row';

jest.mock('expo-router', () => ({}));
jest.mock('react-native-gesture-handler', () => ({}));

const WIDTH = 300;
const EDGE = 20;

const loadCards = async (): Promise<readonly ListingCard[]> => {
  const home = await sampleApiForTests().public.getHome(sampleAreaId('slemani'));
  return home.sections.flatMap(({ items }) => items).slice(0, 5);
};

const showRow = async (hasParallax: boolean) => {
  const cards = await loadCards();
  const cells = new Map<number, RowCell>();
  await render(
    <CardRow
      cards={cards}
      width={WIDTH}
      hasParallax={hasParallax}
      renderCard={(card, index, cell) => {
        cells.set(index, cell);
        return <Text>{card.code}</Text>;
      }}
      testID="row"
    />,
  );
  expect(screen.getByTestId('row')).toBeTruthy();
  const [first, second] = [cells.get(0), cells.get(1)];
  if (!first || !second) throw new Error('The row draws its first cards.');
  return { first, second };
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe('CardRow', () => {
  it('starts at the left edge and holds the next photo back to the left', async () => {
    jest.replaceProperty(I18nManager, 'isRTL', false);
    const { first, second } = await showRow(true);
    expect(first.screenX()).toBe(EDGE);
    expect(second.screenX()).toBe(EDGE + WIDTH + ROW_GAP);
    expect(first.photoShift?.get()).toBeCloseTo(0);
    expect(second.photoShift?.get()).toBeCloseTo(-PARALLAX_REACH);
  });

  it('starts at the right edge in right-to-left, with everything mirrored', async () => {
    jest.replaceProperty(I18nManager, 'isRTL', true);
    const { first, second } = await showRow(true);
    const right = Dimensions.get('window').width - EDGE - WIDTH;
    expect(first.screenX()).toBe(right);
    expect(second.screenX()).toBe(right - WIDTH - ROW_GAP);
    expect(first.photoShift?.get()).toBeCloseTo(0);
    expect(second.photoShift?.get()).toBeCloseTo(PARALLAX_REACH);
  });

  it('works out no parallax for a row that does not show it', async () => {
    const { first } = await showRow(false);
    expect(first.photoShift).toBeUndefined();
  });
});
