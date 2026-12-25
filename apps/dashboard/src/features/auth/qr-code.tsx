'use client';

import { useMemo } from 'react';
import { encode } from 'uqr';

/** Four modules of white around the code, as scanners expect. */
const QUIET_ZONE = 4;

/** One path of unit squares for the dark modules. */
const pathOf = (rows: readonly (readonly boolean[])[]) =>
  rows
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${String(x)} ${String(y)}h1v1h-1z` : '')))
    .join('');

/**
 * A QR code, black on white in every theme so any phone camera reads it. The colours are SVG
 * attributes: the theme has only brand colours, so a `white` or `black` class would do nothing.
 */
export const QrCode = ({ value, label }: { readonly value: string; readonly label: string }) => {
  const { size, path } = useMemo(() => {
    const code = encode(value, { ecc: 'M', border: QUIET_ZONE });
    return { size: code.size, path: pathOf(code.data) };
  }, [value]);
  return (
    <svg
      role="img"
      aria-label={label}
      viewBox={`0 0 ${String(size)} ${String(size)}`}
      shapeRendering="crispEdges"
      className="size-48 self-center rounded-input"
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="black" />
    </svg>
  );
};
