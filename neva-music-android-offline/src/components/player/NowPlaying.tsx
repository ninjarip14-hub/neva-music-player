"use client";
import { AnimatePresence, motion } from "framer-motion";
import { artistName } from "@/lib/text";
import type { Track } from "@/lib/types";
import { usePlayer } from "@/stores/player";
import { LikeButton } from "./Controls";
import Cover3D from "./Cover3D";

export function SongTitle({ track }: { track: Track }) {
  return (
    <div className="now-meta">
      <div className="min-w-0 flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={track.key}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.22 }}
          >
            <h1 className="now-title">{track.title}</h1>
            <p className="now-artist">{artistName(track.artist)}</p>
            {track.album && track.album !== track.title && <p className="now-album">{track.album}</p>}
          </motion.div>
        </AnimatePresence>
      </div>
      <LikeButton trackKey={track.key} />
    </div>
  );
}

export default function NowPlaying() {
  const track = usePlayer((s) => s.current);
  return (
    <section className="now" aria-label="آهنگ فعلی">
      {track && (
        <>
          <Cover3D track={track} />
          <SongTitle track={track} />
        </>
      )}
    </section>
  );
}
