/** Row by row, as in the Uplink logo. The squares never mirror. */
const TILES = [
  'fill-purple',
  'fill-purple',
  'fill-text',
  'fill-purple',
  'fill-purple-dark',
  'fill-purple',
  'fill-text',
  'fill-purple',
  'fill-purple',
] as const;

/**
 * The Uplink Real Estate mark: the Uplink grid inside a house outline. The outline and the light
 * squares take the text colour, so the mark suits both themes. Same drawing as the app icon
 * (apps/mobile/assets/brand).
 */
export const HouseMark = ({ size = 32 }: { readonly size?: number }) => (
  <svg
    aria-hidden
    viewBox="-8 -30.5 46 60.5"
    height={size}
    width={(size * 46) / 60.5}
    className="shrink-0"
  >
    <polyline
      points="-7,30 -7,-7 15,-29 37,-7 37,30"
      fill="none"
      strokeWidth={2}
      strokeMiterlimit={10}
      className="stroke-text"
    />
    {TILES.map((tone, index) => (
      <rect
        key={index}
        x={(index % 3) * 11}
        y={Math.floor(index / 3) * 11}
        width={8}
        height={8}
        className={tone}
      />
    ))}
  </svg>
);
