import type { CircleLayerSpecification } from '@maplibre/maplibre-react-native';

type CircleRadius = NonNullable<NonNullable<CircleLayerSpecification['paint']>['circle-radius']>;

/**
 * A style expression, such as `['get', 'name']`. The library's own `Expression` type is for its
 * older style props and does not fit `LayerSpecification`, so the style-spec one is taken from here.
 */
export type Expression = Extract<CircleRadius, unknown[]>;
