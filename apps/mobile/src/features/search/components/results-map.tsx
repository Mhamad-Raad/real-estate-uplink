import { useMapPins } from '@uplink/api-client';
import type { Bbox, City, ListingFiltersInput } from '@uplink/contracts';
import { radius, screenPadding, space } from '@uplink/design-tokens';
import { useMemo, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CityMap } from '@/features/map';
import { ErrorState, Glass, LogoGridLoader } from '@/ui';
import { atSamePoint, toBbox, toMapCity, toMapStart, toPricePins } from '../map-shapes';
import { PinSheet } from './pin-sheet';
import { NoMatches } from './results-list';
import { SearchAreaButton } from './search-area-button';
import { MAP_CREDIT_SPACE, VIEW_TOGGLE_SPACE } from './view-toggle';

type ResultsMapProps = {
  readonly city: City;
  readonly query: ListingFiltersInput;
  readonly onClearFilters: () => void;
  /** Looks for houses only in the part of the map on screen. */
  readonly onSearchArea: (area: Bbox) => void;
};

/** The results as price pins on the city map; a tap shows that house's card. */
export const ResultsMap = ({ city, query, onClearFilters, onSearchArea }: ResultsMapProps) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const pins = useMapPins(query);
  /** What the map shows now, from a move by hand until a search there. */
  const [movedTo, setMovedTo] = useState<Bbox>();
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
  const together = selected ? atSamePoint(pins.data ?? [], selected) : [];
  const bottom = { bottom: insets.bottom + VIEW_TOGGLE_SPACE + MAP_CREDIT_SPACE };
  // Pins already drawn stay when reading them again fails.
  const isMissing = pins.isError && pins.data === undefined;
  return (
    <View style={styles.fill} testID="results-map">
      <CityMap
        city={mapCity}
        pins={drawn}
        selectedId={selected?.id}
        onSelect={setSelectedId}
        start={query.bbox && toMapStart(query.bbox, width)}
        onMove={(shown, isByHand) => {
          setMovedTo((before) => (isByHand || before ? toBbox(shown) : undefined));
        }}
        onRestart={() => {
          setMovedTo(undefined);
        }}
      />
      {movedTo && (
        <SearchAreaButton
          onPress={() => {
            setMovedTo(undefined);
            onSearchArea(movedTo);
          }}
        />
      )}
      {pins.isPending && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.centered]}>
          <LogoGridLoader />
        </View>
      )}
      {(isMissing || pins.data?.length === 0) && (
        <View pointerEvents="box-none" style={[styles.panel, bottom]}>
          <Glass level="sheet" radius={radius.sheet} hasText>
            {isMissing ? (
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
            pin={selected}
            together={together}
            onSelect={setSelectedId}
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
