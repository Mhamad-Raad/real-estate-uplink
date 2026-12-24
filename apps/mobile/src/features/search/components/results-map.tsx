import { useMapPins } from '@uplink/api-client';
import type { City, ListingFiltersInput } from '@uplink/contracts';
import { radius, screenPadding, space } from '@uplink/design-tokens';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CityMap } from '@/features/map';
import { ErrorState, Glass, LogoGridLoader } from '@/ui';
import { toMapCity, toPricePins } from '../map-shapes';
import { PinSheet } from './pin-sheet';
import { NoMatches } from './results-list';
import { MAP_CREDIT_SPACE, VIEW_TOGGLE_SPACE } from './view-toggle';

type ResultsMapProps = {
  readonly city: City;
  readonly query: ListingFiltersInput;
  readonly onClearFilters: () => void;
};

/** The results as price pins on the city map; a tap shows that house's card. */
export const ResultsMap = ({ city, query, onClearFilters }: ResultsMapProps) => {
  const insets = useSafeAreaInsets();
  const pins = useMapPins(query);
  const [selectedId, setSelectedId] = useState<string>();
  // New filters close the card for good, even if the old filters come back later.
  const search = JSON.stringify(query);
  const [selectedFor, setSelectedFor] = useState(search);
  if (selectedFor !== search) {
    setSelectedFor(search);
    setSelectedId(undefined);
  }
  const drawn = useMemo(() => toPricePins(pins.data ?? []), [pins.data]);
  const mapCity = useMemo(() => toMapCity(city), [city]);
  const selected = pins.data?.find(({ id }) => id === selectedId);
  const bottom = { bottom: insets.bottom + VIEW_TOGGLE_SPACE + MAP_CREDIT_SPACE };
  return (
    <View style={styles.fill} testID="results-map">
      <CityMap city={mapCity} pins={drawn} selectedId={selected?.id} onSelect={setSelectedId} />
      {pins.isPending && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centered]}>
          <LogoGridLoader />
        </View>
      )}
      {(pins.isError || pins.data?.length === 0) && (
        <View pointerEvents="box-none" style={[styles.panel, bottom]}>
          <Glass level="sheet" radius={radius.sheet} hasText>
            {pins.isError ? (
              <ErrorState
                onRetry={() => {
                  void pins.refetch();
                }}
              />
            ) : (
              <NoMatches onClearFilters={onClearFilters} />
            )}
          </Glass>
        </View>
      )}
      {selected && (
        <View pointerEvents="box-none" style={[styles.panel, bottom]}>
          <PinSheet
            key={selected.id}
            code={selected.code}
            onClose={() => {
              setSelectedId(undefined);
            }}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  fill: { flex: 1 },
  centered: { alignItems: 'center', justifyContent: 'center' },
  panel: { position: 'absolute', start: screenPadding, end: screenPadding, gap: space[2] },
});
