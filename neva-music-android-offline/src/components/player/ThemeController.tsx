"use client";
import { useEffect } from "react";
import { colorsFromUrl } from "@/lib/library/cover";
import { coverCache } from "@/lib/library/covers";
import { fixedColors } from "@/lib/settings";
import { light, setPalette } from "@/lib/theme/light";
import { derivePalette, sleeveOf } from "@/lib/theme/palette";
import { usePlayer } from "@/stores/player";
import { useSettings } from "@/stores/settings";

/** Colours follow the cover of the current song, unless the admin fixed the theme. */
export default function ThemeController() {
  const settings = useSettings();
  const current = usePlayer((s) => s.current);

  useEffect(() => {
    let live = true;
    const fixed = fixedColors(settings);
    const apply = (colors: string[] | undefined) => {
      if (live) setPalette(derivePalette(colors?.length ? colors : fixed));
    };
    if (!settings.autoTheme || !current) apply(fixed);
    else if (current.coverId) apply(coverCache.get(current.coverId)?.colors);
    else if (current.coverUrl) void colorsFromUrl(current.coverUrl).then(apply);
    else apply(sleeveOf(current));
    return () => {
      live = false;
    };
  }, [settings, current]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--glass-blur", `${settings.blurIntensity}px`);
    root.dataset.motion = settings.animations ? "on" : "off";
    light.glow = settings.glowIntensity / 100;
  }, [settings]);

  return null;
}
