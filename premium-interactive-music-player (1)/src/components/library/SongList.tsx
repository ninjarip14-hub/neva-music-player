"use client";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Thumb } from "@/components/player/Artwork";
import Icon from "@/components/ui/Icon";
import { artistName, faTime } from "@/lib/text";
import type { Track } from "@/lib/types";
import { findTrack, listKeys, useLibrary } from "@/stores/library";
import { playFrom, toggle, usePlayer } from "@/stores/player";
import { SongMenu } from "./menus";

const ROW = 64;
const SPARE = 6;

/** The current song's thumbnail carries a small string that vibrates while it plays. */
const MiniString = ({ playing }: { playing: boolean }) => (
  <svg viewBox="0 0 28 28" className="mini-string" data-playing={playing || undefined} aria-hidden>
    <path d="M3 14Q14 4 25 14" />
    <path d="M3 14Q14 9 25 14" />
    <path d="M3 14Q14 -1 25 14" />
  </svg>
);

interface RowProps {
  track: Track;
  index: number;
  total: number;
  active: boolean;
  playing: boolean;
  liked: boolean;
  onPlay: (key: string) => void;
  onMenu: (track: Track, anchor: HTMLElement) => void;
}

const Row = memo(function Row({ track, index, total, active, playing, liked, onPlay, onMenu }: RowProps) {
  const openMenu = (anchor: HTMLElement) => onMenu(track, anchor);
  return (
    <div
      role="listitem"
      aria-setsize={total}
      aria-posinset={index + 1}
      className="row"
      data-active={active || undefined}
      style={{ transform: `translateY(${index * ROW}px)` }}
      onContextMenu={(event) => {
        event.preventDefault();
        openMenu(event.currentTarget.querySelector<HTMLElement>(".row-more")!);
      }}
    >
      <button type="button" className="row-main" onClick={() => onPlay(track.key)} aria-current={active || undefined}>
        <span className="thumb">
          <Thumb track={track} />
          {active && <MiniString playing={playing} />}
        </span>
        <span className="row-text">
          <span className="row-title">{track.title}</span>
          <span className="row-artist">{artistName(track.artist)}</span>
        </span>
        {liked && (
          <span className="row-liked" title="پسندیده">
            <Icon name="heartFilled" size={15} />
          </span>
        )}
        <span className="row-time">{track.duration ? faTime(track.duration) : ""}</span>
      </button>
      <button
        type="button"
        className="icon-btn is-small row-more"
        aria-label={`گزینه‌های ${track.title}`}
        aria-haspopup="menu"
        onClick={(event) => openMenu(event.currentTarget)}
      >
        <Icon name="more" size={20} />
      </button>
    </div>
  );
});

/** Only the rows on screen exist, so thousands of songs scroll like ten. */
export default function SongList({ keys }: { keys: string[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<[number, number]>([0, 24]);
  const [menu, setMenu] = useState<{ track: Track; anchor: HTMLElement } | null>(null);
  const currentKey = usePlayer((s) => s.current?.key);
  const playing = usePlayer((s) => s.playing);
  const liked = useLibrary((s) => s.liked);

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const from = Math.max(0, Math.floor(el.scrollTop / ROW) - SPARE);
    const to = Math.ceil((el.scrollTop + el.clientHeight) / ROW) + SPARE;
    setRange((old) => (old[0] === from && old[1] === to ? old : [from, to]));
  }, []);

  useEffect(() => {
    const watch = new ResizeObserver(measure);
    watch.observe(scroller.current!);
    return () => watch.disconnect();
  }, [measure]);

  // Coming back to the page: show the song that was on stage, not the top of the list.
  const placed = useRef(false);
  useLayoutEffect(() => {
    if (placed.current || !keys.length || !currentKey) return;
    placed.current = true;
    const el = scroller.current!;
    const top = keys.indexOf(currentKey) * ROW;
    if (top > el.clientHeight - ROW) el.scrollTop = top - el.clientHeight / 3;
  }, [keys, currentKey]);

  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  }, [keys]);
  const onPlay = useCallback((key: string) => {
    if (usePlayer.getState().current?.key === key) {
      toggle();
      return;
    }
    // From a search, the results play first and the rest of the list follows.
    const shown = new Set(latest.current);
    playFrom([...shown, ...listKeys(useLibrary.getState()).filter((k) => !shown.has(k))], key);
  }, []);
  const onMenu = useCallback((track: Track, anchor: HTMLElement) => {
    setMenu((open) => (open?.track.key === track.key ? null : { track, anchor }));
  }, []);

  return (
    <div
      ref={scroller}
      className="songs"
      onScroll={() => {
        measure();
        if (menu) setMenu(null);
      }}
    >
      <div role="list" aria-label="آهنگ‌ها" style={{ height: keys.length * ROW, position: "relative" }}>
        {keys.slice(range[0], range[1]).map((key, i) => {
          const track = findTrack(key);
          if (!track) return null;
          return (
            <Row
              key={key}
              track={track}
              index={range[0] + i}
              total={keys.length}
              active={key === currentKey}
              playing={key === currentKey && playing}
              liked={liked.has(key)}
              onPlay={onPlay}
              onMenu={onMenu}
            />
          );
        })}
      </div>
      <AnimatePresence>
        {menu && <SongMenu key={menu.track.key} {...menu} onClose={() => setMenu(null)} />}
      </AnimatePresence>
    </div>
  );
}
