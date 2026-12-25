"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion, useDragControls } from "framer-motion";
import Library from "@/components/library/Library";
import Icon from "@/components/ui/Icon";
import { artistName } from "@/lib/text";
import { next, usePlayer } from "@/stores/player";
import { Thumb } from "./Artwork";
import { Elapsed, PlayButton, Total, Transport } from "./Controls";
import Cover3D from "./Cover3D";
import { SongTitle } from "./NowPlaying";
import StringBar from "./StringBar";

/** Phone layout: the list, a small dock, and the full player that slides up over it. */
export default function Pocket() {
  const track = usePlayer((s) => s.current);
  const [open, setOpen] = useState(false);
  const drag = useDragControls();
  const expanded = open && track !== null;

  // The phone's back button closes the player instead of leaving the page.
  useEffect(() => {
    if (!open) return;
    window.history.pushState({ nevaPlayer: true }, "");
    const onBack = () => setOpen(false);
    window.addEventListener("popstate", onBack);
    return () => window.removeEventListener("popstate", onBack);
  }, [open]);
  const close = () => window.history.back();

  return (
    <motion.div className="pocket" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <div className="pocket-list" data-hidden={expanded || undefined} inert={expanded}>
        <Library />
        {track && (
          <div className="pocket-dock">
            <div className="pocket-string">
              <StringBar mode="seek" interactive={false} />
            </div>
            <button type="button" className="pocket-open" onClick={() => setOpen(true)} aria-label="باز کردن پلیر">
              <span className="thumb">
                <Thumb track={track} />
              </span>
              <span className="row-text">
                <span className="row-title">{track.title}</span>
                <span className="row-artist">{artistName(track.artist)}</span>
              </span>
            </button>
            <PlayButton size={22} />
            <button type="button" className="icon-btn is-solid" aria-label="آهنگ بعدی" onClick={next}>
              <Icon name="next" size={24} />
            </button>
          </div>
        )}
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.section
            className="sheet"
            aria-label="پلیر"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 34 }}
            drag="y"
            dragListener={false}
            dragControls={drag}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.7 }}
            onDragEnd={(_, { offset, velocity }) => (offset.y > 110 || velocity.y > 600) && close()}
          >
            <div className="sheet-grip" onPointerDown={(event) => drag.start(event)}>
              <button type="button" className="icon-btn" onClick={close} aria-label="بستن پلیر">
                <Icon name="chevron" size={26} />
              </button>
            </div>
            <div className="sheet-cover" onPointerDown={(event) => drag.start(event)}>
              <Cover3D track={track} />
            </div>
            <SongTitle track={track} />
            <div>
              <div className="sheet-string">
                <StringBar mode="seek" />
              </div>
              <div className="sheet-times" dir="ltr">
                <Elapsed />
                <Total />
              </div>
            </div>
            <Transport />
          </motion.section>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
