"use client";
import { motion } from "framer-motion";
import Icon from "@/components/ui/Icon";
import { getEngine } from "@/lib/audio/engine";
import { toggleLike } from "@/lib/library/actions";
import { faTime } from "@/lib/text";
import { useLibrary } from "@/stores/library";
import {
  cycleRepeat,
  next,
  prev,
  setVolume,
  toggle,
  toggleMute,
  toggleShuffle,
  useClock,
  usePlayer,
} from "@/stores/player";

const REPEAT_LABEL = { off: "تکرار خاموش", all: "تکرار همه", one: "تکرار همین آهنگ" };

export function PlayButton({ size = 28 }: { size?: number }) {
  const playing = usePlayer((s) => s.playing);
  const label = playing ? "توقف" : "پخش";
  return (
    <button type="button" className="play-btn" onClick={toggle} aria-label={label} title={label}>
      <motion.span
        key={String(playing)}
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.18 }}
      >
        <Icon name={playing ? "pause" : "play"} size={size} />
      </motion.span>
    </button>
  );
}

/** Playback controls follow the direction of the tape, so they are not mirrored in RTL. */
export function Transport() {
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  return (
    <div className="transport" dir="ltr">
      <button
        type="button"
        className="icon-btn"
        aria-pressed={shuffle}
        aria-label="پخش درهم"
        title="پخش درهم"
        onClick={toggleShuffle}
      >
        <Icon name="shuffle" />
      </button>
      <button type="button" className="icon-btn is-solid" aria-label="آهنگ قبلی" title="آهنگ قبلی" onClick={prev}>
        <Icon name="prev" size={26} />
      </button>
      <PlayButton />
      <button type="button" className="icon-btn is-solid" aria-label="آهنگ بعدی" title="آهنگ بعدی" onClick={next}>
        <Icon name="next" size={26} />
      </button>
      <button
        type="button"
        className="icon-btn"
        aria-pressed={repeat !== "off"}
        aria-label={REPEAT_LABEL[repeat]}
        title={REPEAT_LABEL[repeat]}
        onClick={cycleRepeat}
      >
        <Icon name={repeat === "one" ? "repeatOne" : "repeat"} />
      </button>
    </div>
  );
}

export function Elapsed() {
  const seconds = useClock((s) => Math.floor(s.scrub ?? s.time));
  return <span className="clock">{faTime(seconds)}</span>;
}

export function Total() {
  const duration = usePlayer((s) => s.duration);
  return <span className="clock">{duration ? faTime(duration) : ""}</span>;
}

export function Volume() {
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  if (!getEngine().controlsVolume) return null;
  const level = muted ? 0 : volume;
  const label = level ? "قطع صدا" : "وصل صدا";
  return (
    <div className="volume" dir="ltr">
      <button type="button" className="icon-btn" aria-label={label} title={label} onClick={toggleMute}>
        <Icon name={level ? "volume" : "mute"} />
      </button>
      <input
        type="range"
        className="range"
        min={0}
        max={1}
        step={0.01}
        value={level}
        aria-label="بلندی صدا"
        style={{ "--fill": `${level * 100}%` } as React.CSSProperties}
        onChange={(event) => setVolume(Number(event.target.value))}
      />
    </div>
  );
}

export function LikeButton({ trackKey }: { trackKey: string }) {
  const liked = useLibrary((s) => s.liked.has(trackKey));
  const label = liked ? "برداشتن از پسندیده‌ها" : "پسندیدن";
  return (
    <button
      type="button"
      className="icon-btn"
      aria-pressed={liked}
      aria-label={label}
      title={label}
      onClick={() => toggleLike(trackKey)}
    >
      <motion.span key={String(liked)} initial={{ scale: liked ? 0.5 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 14 }}>
        <Icon name={liked ? "heartFilled" : "heart"} size={24} />
      </motion.span>
    </button>
  );
}
