type Rgb = readonly [number, number, number];

const channels = (css: string): number[] =>
  css.startsWith('#')
    ? [1, 3, 5].map((start) => Number.parseInt(css.slice(start, start + 2), 16))
    : (css.match(/[\d.]+/g) ?? []).map(Number);

/** Paints a color, see-through or not, over a solid background. */
export const paint = (css: string, background: Rgb = [0, 0, 0]): Rgb => {
  const [r, g, b, alpha = 1] = channels(css);
  if (r === undefined || g === undefined || b === undefined) throw new Error(`Bad color: ${css}`);
  const mix = (top: number, under: number) => top * alpha + under * (1 - alpha);
  return [mix(r, background[0]), mix(g, background[1]), mix(b, background[2])];
};

const luminance = (rgb: Rgb) => {
  const [r, g, b] = rgb.map((value) => {
    const unit = value / 255;
    return unit <= 0.04045 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG contrast ratio, from 1 to 21. */
export const contrast = (a: Rgb, b: Rgb) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};
