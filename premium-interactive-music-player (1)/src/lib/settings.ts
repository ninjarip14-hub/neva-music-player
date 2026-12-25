import { DEFAULT_THEME, THEMES } from "@/lib/theme/palette";

export interface SiteSettings {
  /** Take the colours from the cover of the current song. */
  autoTheme: boolean;
  defaultTheme: string;
  blurIntensity: number;
  glowIntensity: number;
  animations: boolean;
  primaryColor: string;
  accentColor: string;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  autoTheme: true,
  defaultTheme: DEFAULT_THEME,
  blurIntensity: 28,
  glowIntensity: 70,
  animations: true,
  primaryColor: THEMES[DEFAULT_THEME].colors[0],
  accentColor: THEMES[DEFAULT_THEME].colors[1],
};

const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

function inRange(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback;
}

/** Accepts anything and returns valid settings, falling back to `base` field by field. */
export function cleanSettings(input: unknown, base: SiteSettings = DEFAULT_SETTINGS): SiteSettings {
  const v = (input && typeof input === "object" ? input : {}) as Partial<Record<keyof SiteSettings, unknown>>;
  return {
    autoTheme: typeof v.autoTheme === "boolean" ? v.autoTheme : base.autoTheme,
    animations: typeof v.animations === "boolean" ? v.animations : base.animations,
    defaultTheme: typeof v.defaultTheme === "string" && v.defaultTheme in THEMES ? v.defaultTheme : base.defaultTheme,
    blurIntensity: inRange(v.blurIntensity, 0, 60, base.blurIntensity),
    glowIntensity: inRange(v.glowIntensity, 0, 100, base.glowIntensity),
    primaryColor: isHex(v.primaryColor) ? v.primaryColor : base.primaryColor,
    accentColor: isHex(v.accentColor) ? v.accentColor : base.accentColor,
  };
}

export const fixedColors = (s: SiteSettings): string[] => [
  s.primaryColor,
  s.accentColor,
  THEMES[s.defaultTheme]?.colors[2] ?? THEMES[DEFAULT_THEME].colors[2],
];
