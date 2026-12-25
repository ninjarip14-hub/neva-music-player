"use client";
import { useEffect } from "react";
import dynamic from "next/dynamic";
import { MotionConfig } from "framer-motion";
import { useHash } from "@/lib/hooks";
import { loadSite, openLibrary } from "@/lib/library/actions";
import type { SiteSettings } from "@/lib/settings";
import { readLocal } from "@/lib/storage";
import { restoreSession, startPlayer } from "@/stores/player";
import { useSettings } from "@/stores/settings";
import AmbientLight from "./player/AmbientLight";
import PlayerView from "./player/PlayerView";
import ThemeController from "./player/ThemeController";
import Toaster from "./ui/Toaster";

const AdminView = dynamic(() => import("./admin/AdminView"), { ssr: false });

/** Persian and Latin are separate files. Waits for both, but never long enough to be felt. */
const fontReady = () => {
  const font = '800 100px "Vazirmatn Variable"';
  return Promise.race([
    Promise.all([document.fonts.load(font, "ن"), document.fonts.load(font, "N")]).catch(() => {}),
    new Promise((resolve) => setTimeout(resolve, 600)),
  ]);
};

let booted = false;
async function boot(settings: SiteSettings) {
  if (booted) return;
  booted = true;
  useSettings.setState(settings);
  startPlayer();
  const onSite = readLocal<{ key: string } | null>("neva:last", null)?.key.startsWith("server:");
  await fontReady();
  await openLibrary();
  if (!onSite) restoreSession();
  await loadSite();
  if (onSite) restoreSession();
}

export default function App({ settings }: { settings: SiteSettings }) {
  const admin = useHash() === "#admin";
  const animations = useSettings((s) => s.animations);

  useEffect(() => {
    void boot(settings);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      void navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, [settings]);

  return (
    <MotionConfig reducedMotion={animations ? "user" : "always"}>
      <ThemeController />
      <AmbientLight />
      {admin ? <AdminView /> : <PlayerView />}
      <Toaster />
    </MotionConfig>
  );
}
