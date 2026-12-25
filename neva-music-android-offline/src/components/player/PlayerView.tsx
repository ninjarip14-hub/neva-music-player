"use client";
import { useEffect } from "react";
import { AnimatePresence } from "framer-motion";
import { useMediaQuery } from "@/lib/hooks";
import { useLibrary } from "@/stores/library";
import { seek, toggle, toggleMute, useClock, usePlayer } from "@/stores/player";
import Desk from "./Desk";
import DropZone from "./DropZone";
import Pocket from "./Pocket";
import StringBar from "./StringBar";
import Welcome from "./Welcome";

function useShortcuts() {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || !usePlayer.getState().current) return;
      const target = event.target as HTMLElement;
      if (target.closest("input, textarea, select, [role=menu]")) return;
      if (event.code === "Space" && !target.closest("button, a")) {
        event.preventDefault();
        toggle();
      } else if (event.key === "ArrowRight") seek(useClock.getState().time + 5);
      else if (event.key === "ArrowLeft") seek(useClock.getState().time - 5);
      else if (event.code === "KeyM") toggleMute();
      else if (event.key === "/") {
        event.preventDefault();
        document.querySelector<HTMLInputElement>("#search")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

export default function PlayerView() {
  useShortcuts();
  const wide = useMediaQuery("(min-width: 760px)");
  const onStage = usePlayer((s) => s.current !== null);
  const stage = useLibrary((s) => {
    if (!s.ready) return "loading";
    return s.tracks.size || s.scan || s.collection !== "device" || onStage ? "library" : "welcome";
  });

  return (
    <main className="player" data-stage={stage}>
      <AnimatePresence mode="wait">
        {stage === "welcome" && <Welcome key="welcome" />}
        {stage === "library" && (wide ? <Desk key="desk" /> : <Pocket key="pocket" />)}
      </AnimatePresence>
      {/* One string for the whole visit: it slides from the welcome screen down to the controls. */}
      {(stage === "welcome" || (stage === "library" && wide)) && (
        <div className="stage-string">
          <StringBar mode={stage === "welcome" ? "idle" : "seek"} />
        </div>
      )}
      <DropZone />
    </main>
  );
}
