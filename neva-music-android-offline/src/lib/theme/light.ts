import { hexToRgb, type Rgb } from "./color";
import type { Palette } from "./palette";

const TRACKED = ["bg", "l1", "l2", "l3", "accent"] as const;
type Lights = Record<(typeof TRACKED)[number], Rgb>;

const dark = (): Lights => ({
  bg: [0.05, 0.09, 0.1],
  l1: [0.05, 0.3, 0.3],
  l2: [0.08, 0.16, 0.36],
  l3: [0.35, 0.22, 0.08],
  accent: [0.6, 0.9, 0.86],
});

/** Colours the canvases draw with. They glide to the new song's palette. */
export const light = {
  now: dark(),
  lamp: [0.7, 0.55] as [number, number],
  glow: 0.7,
  /** Louder bass, brighter room. */
  level: 0,
};
let target = dark();
let lampTarget: [number, number] = [0.7, 0.55];

export function setPalette(palette: Palette) {
  target = Object.fromEntries(TRACKED.map((name) => [name, hexToRgb(palette[name])])) as Lights;
  const style = document.documentElement.style;
  style.setProperty("--bg", palette.bg);
  style.setProperty("--l1", palette.l1);
  style.setProperty("--accent", palette.accent);
  style.setProperty("--on-accent", palette.onAccent);
  style.setProperty("--ink", palette.ink);
  style.setProperty("--ink-2", palette.ink2);
  // The phone browser's own bar takes the room's colour too.
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", palette.bg);
}

/** Where the light comes from: the centre of the cover, 0..1 from bottom-left. */
export function setLamp(x: number, y: number) {
  lampTarget = [x, y];
}

let last = 0;
/** Safe to call from several animation loops; it advances once per frame. */
export function stepLight(time: number) {
  if (time === last) return;
  const k = 1 - Math.exp(-Math.min(0.1, (time - last) / 1000) * 3.2);
  last = time;
  for (const name of TRACKED) {
    for (let i = 0; i < 3; i++) light.now[name][i] += (target[name][i] - light.now[name][i]) * k;
  }
  for (let i = 0; i < 2; i++) light.lamp[i] += (lampTarget[i] - light.lamp[i]) * k;
}

export const css = ([r, g, b]: Rgb, alpha = 1) =>
  `rgb(${(r * 255) | 0} ${(g * 255) | 0} ${(b * 255) | 0} / ${alpha})`;
