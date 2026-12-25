import { create } from "zustand";
import { getEngine } from "@/lib/audio/engine";
import { setDuration } from "@/lib/library/actions";
import { artUrl } from "@/lib/library/covers";
import { AccessDenied, forgetOpened, keepAhead, MissingFile, sourceFor } from "@/lib/library/source";
import { readLocal, writeLocal } from "@/lib/storage";
import { artistName } from "@/lib/text";
import type { Track } from "@/lib/types";
import { findTrack, listKeys, useLibrary } from "./library";
import { toast } from "./toast";

export type Repeat = "off" | "all" | "one";

interface PlayerState {
  current: Track | null;
  /** The list as shown, and the order it is played in (shuffled or not). */
  base: string[];
  order: string[];
  pos: number;
  playing: boolean;
  shuffle: boolean;
  repeat: Repeat;
  volume: number;
  muted: boolean;
  duration: number;
  /** Which way the cover flips: 1 forward, -1 back. */
  turn: 1 | -1;
}

export const usePlayer = create<PlayerState>()(() => ({
  current: null,
  base: [],
  order: [],
  pos: 0,
  playing: false,
  shuffle: false,
  repeat: "off",
  volume: 0.85,
  muted: false,
  duration: 0,
  turn: 1,
}));

/** Kept apart from the player so a ticking clock re-renders only the clock. */
export const useClock = create<{ time: number; scrub: number | null }>()(() => ({ time: 0, scrub: null }));

const get = usePlayer.getState;
const set = usePlayer.setState;

const AHEAD = 40;
/** The key whose audio is in the <audio> element. */
let loaded: string | null = null;
let attempt = 0;
let failures = 0;
/** The song that already had its second chance. */
let retried: string | null = null;

function shuffled(keys: string[], first?: string): string[] {
  const rest = keys.filter((key) => key !== first);
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return first === undefined ? rest : [first, ...rest];
}

function setQueue(keys: string[], key: string) {
  const { shuffle } = get();
  const order = shuffle ? shuffled(keys, key) : keys;
  set({ base: keys, order, pos: Math.max(0, order.indexOf(key)) });
}

const remember = () => {
  const { current } = get();
  if (current) {
    const { collection } = useLibrary.getState();
    writeLocal("neva:last", { key: current.key, time: Math.floor(useClock.getState().time), collection });
  }
};

/* ---- playing ---- */

function giveUp(track: Track, error: unknown) {
  if (error instanceof AccessDenied) {
    set({ playing: false });
    toast("برای پخش باید اجازهٔ دیدن پوشهٔ موسیقی را بدهی.");
    return;
  }
  toast(
    error instanceof MissingFile
      ? `«${track.title}» دیگر سر جایش نیست.`
      : `این مرورگر نمی‌تواند «${track.title}» را پخش کند.`,
  );
  if (++failures < 3 && get().order.length > 1) step(1);
  else set({ playing: false });
}

async function start(track: Track, at = 0, again = false) {
  const mine = ++attempt;
  if (!again) retried = null;
  set({ playing: true });
  try {
    const source = sourceFor(track);
    const ready = source instanceof Promise ? await source : source;
    if (mine !== attempt) return;
    // The second time without the type the system gave the file, so the browser looks inside instead.
    getEngine().load(again && ready instanceof Blob ? ready.slice(0, ready.size, "") : ready, at);
    loaded = track.key;
  } catch (error) {
    if (mine === attempt) giveUp(track, error);
    return;
  }
  try {
    await getEngine().play();
  } catch (error) {
    // Unsupported files are reported by the element's own error event.
    if (mine === attempt && (error as DOMException).name === "NotAllowedError") set({ playing: false });
    return;
  }
  if (mine !== attempt) return;
  failures = 0;
  remember();
  const { order, pos } = get();
  void keepAhead(order.slice(pos + 1, pos + 1 + AHEAD));
  if (track.key.startsWith("server:")) {
    void fetch(`/api/tracks/${track.key.slice(7)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "play" }),
    }).catch(() => {});
  }
}

function show(track: Track, turn: 1 | -1, at = 0) {
  set({ current: track, turn, duration: track.duration });
  useClock.setState({ time: at, scrub: null });
}

function goTo(pos: number, turn: 1 | -1) {
  const track = findTrack(get().order[pos]);
  if (!track) return;
  set({ pos });
  show(track, turn);
  void start(track);
}

function step(turn: 1 | -1) {
  const { order, pos, base, shuffle } = get();
  if (!order.length) return;
  const target = pos + turn;
  if (target >= order.length && shuffle) set({ order: shuffled(base) });
  goTo((target + order.length) % order.length, turn);
}

export function playFrom(keys: string[], key: string) {
  const track = findTrack(key);
  if (!track) return;
  const turn = keys.indexOf(key) >= keys.indexOf(get().current?.key ?? "") ? 1 : -1;
  failures = 0;
  setQueue(keys, key);
  show(track, turn);
  void start(track);
}

/** Puts a song on stage without playing it. */
function cue(keys: string[], track: Track, at = 0) {
  setQueue(keys, track.key);
  show(track, 1, at);
}

export function toggle() {
  const { current, playing } = get();
  if (!current) return;
  if (playing) {
    set({ playing: false });
    getEngine().audio.pause();
  } else if (loaded === current.key) {
    set({ playing: true });
    getEngine().play().catch(() => set({ playing: false }));
  } else {
    failures = 0;
    void start(current, useClock.getState().time);
  }
}

export function seek(time: number) {
  const { current, duration } = get();
  const target = Math.max(0, Math.min(time, duration || time));
  useClock.setState({ time: target });
  if (current && loaded === current.key) getEngine().audio.currentTime = target;
}

export function next() {
  failures = 0;
  step(1);
}

export function prev() {
  failures = 0;
  if (useClock.getState().time > 3 || get().pos === 0) seek(0);
  else step(-1);
}

function finish() {
  const { repeat, order, pos } = get();
  if (repeat === "one") {
    seek(0);
    void getEngine().play();
  } else if (pos + 1 < order.length || repeat === "all") {
    step(1);
  } else {
    set({ playing: false });
    seek(0);
  }
}

export function playNext(key: string) {
  const { order, base, pos, current } = get();
  if (key === current?.key) return;
  const insert = (keys: string[], after: number) => {
    const rest = keys.filter((k) => k !== key);
    const anchor = current ? rest.indexOf(current.key) : after;
    return [...rest.slice(0, anchor + 1), key, ...rest.slice(anchor + 1)];
  };
  const reordered = insert(order, pos);
  set({ order: reordered, base: insert(base, pos), pos: current ? reordered.indexOf(current.key) : pos });
}

/* ---- settings ---- */

export function toggleShuffle() {
  const { shuffle, base, current } = get();
  set({ shuffle: !shuffle });
  writeLocal("neva:shuffle", !shuffle);
  if (current) setQueue(base, current.key);
}

export function cycleRepeat() {
  const repeat = ({ off: "all", all: "one", one: "off" } as const)[get().repeat];
  set({ repeat });
  writeLocal("neva:repeat", repeat);
}

export function setVolume(volume: number) {
  const level = Math.max(0, Math.min(1, volume));
  set({ volume: level, muted: false });
  getEngine().setVolume(level);
  writeLocal("neva:vol", level);
}

export function toggleMute() {
  const muted = !get().muted;
  set({ muted });
  getEngine().setVolume(muted ? 0 : get().volume);
}

/* ---- keeping up with the library ---- */

function followLibrary() {
  const library = useLibrary.getState();
  if (!library.ready) return;
  const { current } = get();
  const fresh = current && findTrack(current.key);
  if (fresh) {
    if (fresh !== current) set({ current: fresh });
    return;
  }
  if (current) {
    attempt++;
    loaded = null;
    getEngine().audio.pause();
    getEngine().unload();
    set({ current: null, playing: false, base: [], order: [], pos: 0 });
  }
  // Never an empty stage while there are songs to show.
  const keys = listKeys(library);
  const first = keys.length ? findTrack(keys[0]) : undefined;
  if (first) cue(keys, first);
}

/** Songs found while something is already playing join the queue. */
function growQueue() {
  const { current, base, order, pos, shuffle } = get();
  const library = useLibrary.getState();
  if (!current || library.query) return;
  const keys = listKeys(library);
  const found = new Set(keys);
  // Only when the list on screen is the one being played.
  if (!found.has(current.key) || !base.every((key) => found.has(key))) return;
  if (!shuffle) {
    set({ base: keys, order: keys, pos: keys.indexOf(current.key) });
    return;
  }
  const known = new Set(base);
  const added = shuffled(keys.filter((key) => !known.has(key)));
  if (added.length) set({ base: keys, order: [...order.slice(0, pos + 1), ...shuffled([...order.slice(pos + 1), ...added])] });
}

export function restoreSession() {
  const last = readLocal<{ key: string; time: number; collection: string } | null>("neva:last", null);
  const track = last && findTrack(last.key);
  if (!last || !track) {
    followLibrary();
    return;
  }
  useLibrary.setState({ collection: last.collection });
  let keys = listKeys(useLibrary.getState());
  if (!keys.includes(track.key)) {
    useLibrary.setState({ collection: track.key.startsWith("server:") ? "site" : "device" });
    keys = listKeys(useLibrary.getState());
  }
  cue(keys, track, last.time);
}

/* ---- lock screen and hardware keys ---- */

async function describeForSystem(track: Track) {
  const art = track.coverUrl ?? (track.coverId && (await artUrl(track.coverId)));
  if (get().current?.key !== track.key) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: artistName(track.artist),
    album: track.album,
    artwork: art ? [{ src: art, sizes: "512x512", type: "image/jpeg" }] : [],
  });
}

function connectSystemControls() {
  if (!("mediaSession" in navigator)) return;
  const on = (action: MediaSessionAction, run: MediaSessionActionHandler) => {
    try {
      navigator.mediaSession.setActionHandler(action, run);
    } catch {
      // Not every browser knows every action.
    }
  };
  on("play", () => !get().playing && toggle());
  on("pause", () => get().playing && toggle());
  on("nexttrack", next);
  on("previoustrack", prev);
  on("seekto", ({ seekTime }) => seekTime !== undefined && seek(seekTime));
  on("seekforward", ({ seekOffset }) => seek(useClock.getState().time + (seekOffset ?? 10)));
  on("seekbackward", ({ seekOffset }) => seek(useClock.getState().time - (seekOffset ?? 10)));
}

/* ---- wiring, once per page ---- */

let wired = false;
export function startPlayer() {
  if (wired) return;
  wired = true;
  const engine = getEngine();
  const { audio } = engine;

  set({
    shuffle: readLocal("neva:shuffle", false),
    repeat: readLocal<Repeat>("neva:repeat", "off"),
    volume: readLocal("neva:vol", 0.85),
  });
  engine.setVolume(get().volume);
  connectSystemControls();

  let savedAt = 0;
  audio.addEventListener("timeupdate", () => {
    if (loaded !== get().current?.key) return;
    useClock.setState({ time: audio.currentTime });
    if (Date.now() - savedAt > 4000) {
      savedAt = Date.now();
      remember();
      if (audio.duration && Number.isFinite(audio.duration)) {
        navigator.mediaSession?.setPositionState?.({
          duration: audio.duration,
          position: Math.min(audio.currentTime, audio.duration),
        });
      }
    }
  });
  audio.addEventListener("durationchange", () => {
    if (!Number.isFinite(audio.duration) || !loaded || loaded !== get().current?.key) return;
    set({ duration: audio.duration });
    setDuration(loaded, audio.duration);
  });
  audio.addEventListener("pause", () => {
    // Paused from outside: unplugged headphones, a call, another app.
    if (!audio.ended && loaded === get().current?.key) set({ playing: false });
    remember();
  });
  audio.addEventListener("play", () => set({ playing: true }));
  audio.addEventListener("ended", finish);
  audio.addEventListener("error", () => {
    const { current } = get();
    if (!current || !audio.getAttribute("src") || loaded !== current.key) return;
    loaded = null;
    // Files change on disk and engines trip over good ones, so a song gets a second chance.
    if (retried !== current.key && get().playing) {
      retried = current.key;
      forgetOpened(current.key);
      void start(current, useClock.getState().time, true);
      return;
    }
    if (get().playing) giveUp(current, null);
  });
  window.addEventListener("pagehide", remember);

  usePlayer.subscribe((s, before) => {
    if (s.current && s.current !== before.current && "mediaSession" in navigator) void describeForSystem(s.current);
    if (s.playing !== before.playing && "mediaSession" in navigator) {
      navigator.mediaSession.playbackState = s.playing ? "playing" : "paused";
    }
    if (s.current !== before.current || s.playing !== before.playing) {
      document.title = s.current && s.playing ? `${s.current.title} – ${artistName(s.current.artist)}` : "نِوا";
    }
  });
  useLibrary.subscribe((s, before) => {
    if (s.tracks !== before.tracks || s.site !== before.site) followLibrary();
    if (before.scan && !s.scan) growQueue();
  });
}

/** Exact position for the animated string; the clock store only ticks a few times a second. */
export const playhead = () =>
  loaded && loaded === get().current?.key ? getEngine().audio.currentTime : useClock.getState().time;
