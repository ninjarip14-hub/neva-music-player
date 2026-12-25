"use client";
import { useEffect, useRef, useState } from "react";
import { animate, motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { motionAllowed } from "@/lib/hooks";
import { setLamp } from "@/lib/theme/light";
import type { Track } from "@/lib/types";
import { findTrack } from "@/stores/library";
import { usePlayer } from "@/stores/player";
import { Art } from "./Artwork";

/** Layers between the two faces that give the slab its thickness. */
const EDGE = [-9, -6, -3, 0, 3, 6, 9];
const FLIP = { type: "spring", stiffness: 60, damping: 15, mass: 0.9 } as const;

interface Slab {
  /** What is printed on the front and on the back. */
  faces: [string | null, string | null];
  angle: number;
}

const facesViewer = (angle: number) => Math.cos((angle * Math.PI) / 180) >= 0;

/** The cover as a block of glass. Changing the song turns it over. */
export default function Cover3D({ track }: { track: Track }) {
  const scene = useRef<HTMLDivElement>(null);
  const turn = usePlayer((s) => s.turn);
  const [slab, setSlab] = useState<Slab>({ faces: [track.key, null], angle: 0 });
  const showing = facesViewer(slab.angle) ? 0 : 1;

  if (slab.faces[showing] !== track.key) {
    const faces: Slab["faces"] = showing === 0 ? [slab.faces[0], track.key] : [track.key, slab.faces[1]];
    setSlab({ faces, angle: slab.angle - turn * 180 });
  }

  // Safari paints the far side through the near one, so the side to show is decided here.
  const flip = useMotionValue(0);
  const front = useTransform(flip, (angle) => (facesViewer(angle) ? "visible" : "hidden"));
  const back = useTransform(flip, (angle) => (facesViewer(angle) ? "hidden" : "visible"));
  useEffect(() => {
    if (!motionAllowed()) {
      flip.set(slab.angle);
      return;
    }
    const turning = animate(flip, slab.angle, FLIP);
    return () => turning.stop();
  }, [flip, slab.angle]);

  const rotateX = useSpring(0, { stiffness: 70, damping: 16 });
  const rotateY = useSpring(0, { stiffness: 70, damping: 16 });

  useEffect(() => {
    const el = scene.current!;
    const place = () => {
      const box = el.getBoundingClientRect();
      setLamp((box.left + box.width / 2) / window.innerWidth, 1 - (box.top + box.height / 2) / window.innerHeight);
    };
    place();
    const settled = setTimeout(place, 700); // again once the phone sheet has slid into place
    const watch = new ResizeObserver(place);
    watch.observe(document.documentElement);
    watch.observe(el);

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch" || !motionAllowed()) return;
      const box = el.getBoundingClientRect();
      const x = (event.clientX - box.left - box.width / 2) / window.innerWidth;
      const y = (event.clientY - box.top - box.height / 2) / window.innerHeight;
      rotateY.set(x * 26);
      rotateX.set(y * -22);
      el.style.setProperty("--shine-x", `${50 - x * 130}%`);
      el.style.setProperty("--shine-y", `${12 - y * 60}%`);
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      clearTimeout(settled);
      watch.disconnect();
      window.removeEventListener("pointermove", onMove);
    };
  }, [rotateX, rotateY]);

  const face = (index: 0 | 1) => {
    const key = slab.faces[index];
    const printed = key === track.key ? track : key ? findTrack(key) : undefined;
    return (
      <motion.div
        className="slab-face"
        data-side={index === 0 ? "front" : "back"}
        style={{ visibility: index === 0 ? front : back }}
      >
        {printed && <Art track={printed} />}
        <span className="slab-gloss" />
      </motion.div>
    );
  };

  return (
    <div ref={scene} className="slab-scene" aria-hidden>
      <span className="slab-shadow" />
      <motion.div className="slab" style={{ rotateX, rotateY }}>
        <motion.div className="slab" style={{ rotateY: flip }}>
          {EDGE.map((z) => (
            <span key={z} className="slab-edge" style={{ transform: `translateZ(${z}px)` }} />
          ))}
          {face(0)}
          {face(1)}
        </motion.div>
      </motion.div>
    </div>
  );
}
