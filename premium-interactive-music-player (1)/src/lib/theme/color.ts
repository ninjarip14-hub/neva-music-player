/** sRGB, each channel 0..1 */
export type Rgb = [number, number, number];
export interface Lch {
  l: number;
  c: number;
  h: number;
}

const toLinear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

export function hexToRgb(hex: string): Rgb {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export const rgbToHex = (rgb: Rgb) =>
  `#${rgb.map((v) => Math.round(clamp(v, 0, 1) * 255).toString(16).padStart(2, "0")).join("")}`;

/** OKLab keeps lightness perceptual, so contrast can be guaranteed whatever the hue. */
export function rgbToLab([r, g, b]: Rgb): Rgb {
  const R = toLinear(r);
  const G = toLinear(g);
  const B = toLinear(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function labToRgb([L, a, b]: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    toGamma(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    toGamma(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    toGamma(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

const labToLch = ([l, a, b]: Rgb): Lch => ({ l, c: Math.hypot(a, b), h: Math.atan2(b, a) });
export const hexToLch = (hex: string) => labToLch(rgbToLab(hexToRgb(hex)));

/** Lowers chroma until the colour fits sRGB, keeping lightness and hue. */
export function lchToHex({ l, c, h }: Lch): string {
  let chroma = c;
  for (;;) {
    const rgb = labToRgb([l, chroma * Math.cos(h), chroma * Math.sin(h)]);
    if (chroma < 0.002 || rgb.every((v) => v >= -0.002 && v <= 1.002)) return rgbToHex(rgb);
    chroma *= 0.94;
  }
}

interface Cluster {
  lab: Rgb;
  n: number;
}

const distance = (p: Rgb, q: Rgb) => Math.hypot((p[0] - q[0]) * 0.5, p[1] - q[1], p[2] - q[2]);

function cluster(pixels: Rgb[], k: number): Cluster[] {
  const sorted = [...pixels].sort((p, q) => p[0] - q[0]);
  let centers = Array.from({ length: k }, (_, i) => sorted[Math.floor(((i + 0.5) / k) * sorted.length)]);
  let counts: number[] = [];
  for (let round = 0; round < 8; round++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const p of pixels) {
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < centers.length; i++) {
        const d = distance(p, centers[i]);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      const sum = sums[best];
      sum[0] += p[0];
      sum[1] += p[1];
      sum[2] += p[2];
      sum[3]++;
    }
    centers = sums.map((s, i) => (s[3] ? ([s[0] / s[3], s[1] / s[3], s[2] / s[3]] as Rgb) : centers[i]));
    counts = sums.map((s) => s[3]);
  }
  return centers.map((lab, i) => ({ lab, n: counts[i] })).filter((c) => c.n > 0);
}

/** Up to three colours that describe an image, most characteristic first. */
export function dominantColors(rgba: Uint8ClampedArray): string[] {
  const pixels: Rgb[] = [];
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] > 127) pixels.push(rgbToLab([rgba[i] / 255, rgba[i + 1] / 255, rgba[i + 2] / 255]));
  }
  if (!pixels.length) return [];

  const score = ({ lab, n }: Cluster) => {
    const { l, c } = labToLch(lab);
    const usable = l < 0.3 ? 0.3 + l : l > 0.85 ? 0.45 : 1;
    return Math.sqrt(n / pixels.length) * (0.12 + Math.min(c, 0.2) * 5) * usable;
  };
  const rest = cluster(pixels, 6)
    .map((c) => ({ ...c, score: score(c) }))
    .sort((a, b) => b.score - a.score);

  const picked = [rest.shift()!];
  while (rest.length && picked.length < 3) {
    const value = (c: (typeof rest)[number]) =>
      c.score * (0.25 + Math.min(1, Math.min(...picked.map((p) => distance(p.lab, c.lab))) / 0.18));
    rest.sort((a, b) => value(b) - value(a));
    picked.push(rest.shift()!);
  }
  return picked.map((c) => lchToHex(labToLch(c.lab)));
}
