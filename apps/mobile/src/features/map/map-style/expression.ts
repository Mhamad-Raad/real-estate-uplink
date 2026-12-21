import type { CircleLayerSpecification } from '@maplibre/maplibre-react-native';

type CircleRadius = NonNullable<NonNullable<CircleLayerSpecification['paint']>['circle-radius']>;

/** A style expression, such as `['get', 'name']`. The map library does not export the type. */
export type Expression = Extract<CircleRadius, unknown[]>;
