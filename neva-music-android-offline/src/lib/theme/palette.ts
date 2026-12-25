import { clamp, hexToLch, lchToHex, type Lch } from "./color";
import type { Track } from "@/lib/types";

export interface Palette {
  /** Room colour. */
  bg: string;
  /** Three lights that spill out from behind the cover. */
  l1: string;
  l2: string;
  l3: string;
  /** Whatever is "now": play button, string, active song. */
  accent: string;
  onAccent: string;
  ink: string;
  ink2: string;
}

/**
 * Lightness is fixed per role and only hue and chroma come from the cover,
 * so text stays readable on every album.
 */
export function derivePalette(colors: string[]): Palette {
  const a = hexToLch(colors[0] ?? "#2aa7a0");
  const b = colors[1] ? hexToLch(colors[1]) : { ...a, l: a.l - 0.08, h: a.h + 0.35 };
  const c = colors[2] ? hexToLch(colors[2]) : { ...a, l: a.l + 0.05, h: a.h - 0.35 };
  // The main colour leads, unless it is close to grey and something else on the cover is not.
  const vivid = a.c > 0.022 ? a : [a, b, c].reduce((best, x) => (x.c > best.c ? x : best));
  const grey = vivid.c < 0.018;

  const lamp = (x: Lch, min: number, max: number) =>
    lchToHex({ l: clamp(x.l, min, max), c: Math.min(x.c * 1.05, 0.14), h: x.h });

  return {
    bg: lchToHex({ l: 0.19, c: Math.min(a.c * 0.4, 0.042), h: a.h }),
    l1: lamp(a, 0.33, 0.43),
    l2: lamp(b, 0.28, 0.39),
    l3: lamp(c, 0.28, 0.39),
    accent: lchToHex({ l: 0.86, c: grey ? 0.006 : clamp(vivid.c * 1.5, 0.05, 0.12), h: vivid.h }),
    onAccent: lchToHex({ l: 0.22, c: grey ? 0 : 0.04, h: vivid.h }),
    ink: lchToHex({ l: 0.97, c: 0.006, h: a.h }),
    ink2: lchToHex({ l: 0.83, c: Math.min(a.c * 0.2, 0.022), h: a.h }),
  };
}

/** Pigments of Persian tile and miniature: [primary, second, third]. */
export const THEMES: Record<string, { name: string; colors: [string, string, string] }> = {
  firouzeh: { name: "فیروزه", colors: ["#2aa7a0", "#2b4fa8", "#2f8f6b"] },
  lajvard: { name: "لاجورد", colors: ["#3558c9", "#2a93a8", "#6a4bb5"] },
  zaferan: { name: "زعفران", colors: ["#d08a22", "#a2402c", "#8f6f2a"] },
  anar: { name: "انار", colors: ["#b32c45", "#d0703a", "#7a2f6e"] },
  pesteh: { name: "پسته", colors: ["#7da04f", "#2c8a78", "#a39a45"] },
  banafsheh: { name: "بنفشه", colors: ["#7d5bb8", "#bd5a88", "#3f6fb5"] },
};

export const DEFAULT_THEME = "firouzeh";

/** Songs without artwork get a plain coloured sleeve: [sleeve, letter]. */
const SLEEVES: [string, string][] = [
  ["#1f6f6b", "#58b3aa"],
  ["#2b4488", "#6d8bd6"],
  ["#99651a", "#dba348"],
  ["#7f2638", "#c9596d"],
  ["#54692f", "#94b063"],
  ["#4d3163", "#9470b0"],
  ["#8a4a3a", "#cd8570"],
  ["#374a54", "#728d9b"],
];

export function sleeveOf(track: Pick<Track, "artist" | "title">): [string, string] {
  const seed = track.artist || track.title;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return SLEEVES[hash % SLEEVES.length];
}
