// WCAG 2.2 contrast ratio between two opaque #RRGGBB colours (https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio).

const channel = (c: number) => {
  const s = c / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

const luminance = (hex: string) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m?.[1]) throw new Error(`contrastRatio needs an opaque #RRGGBB colour, got ${hex}`);
  const n = parseInt(m[1], 16);
  return 0.2126 * channel(n >> 16) + 0.7152 * channel((n >> 8) & 0xff) + 0.0722 * channel(n & 0xff);
};

export const contrastRatio = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

const rgba = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\)$/i;

/** Colour seen when `top` (rgba or #RRGGBB) is drawn over the opaque `bottom` (#RRGGBB). */
export const composite = (top: string, bottom: string) => {
  const m = rgba.exec(top);
  if (!m) return top.toUpperCase();
  const [r, g, b, a] = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  const base = parseInt(bottom.slice(1), 16);
  const mix = (fg: number, bg: number) => Math.round(fg * a + bg * (1 - a));
  const out = [mix(r, base >> 16), mix(g, (base >> 8) & 0xff), mix(b, base & 0xff)];
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
};
