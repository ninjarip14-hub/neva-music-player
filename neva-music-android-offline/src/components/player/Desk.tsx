"use client";
import { motion } from "framer-motion";
import Library from "@/components/library/Library";
import { Elapsed, Total, Transport, Volume } from "./Controls";
import NowPlaying from "./NowPlaying";

/** Wide layout: the cover, the list, and the controls under the string. */
export default function Desk() {
  return (
    <motion.div
      className="desk"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.5 }}
    >
      <div className="desk-stage">
        <NowPlaying />
        <Library />
      </div>
      <footer className="dock" dir="ltr">
        <Elapsed />
        <Transport />
        <div className="dock-end">
          <Volume />
          <Total />
        </div>
      </footer>
    </motion.div>
  );
}
