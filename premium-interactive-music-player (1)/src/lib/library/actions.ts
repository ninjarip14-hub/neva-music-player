import { findTrack, useLibrary } from "@/stores/library";
import { toast } from "@/stores/toast";
import { readLocal, writeLocal } from "@/lib/storage";
import { buildHaystack, faCount, songCount } from "@/lib/text";
import type { MyPlaylist, ServerPlaylist, ServerTrack, SortKey, Track, TrackSource } from "@/lib/types";
import { hashPicture, makeCover } from "./cover";
import { coverCache, dropCovers } from "./covers";
import {
  clearEverything,
  freeSpace,
  getAll,
  getOne,
  remove,
  save,
  type FolderRecord,
  type LegacyRecord,
} from "./db";
import {
  folderMode,
  pickFolder,
  pickWithInput,
  readDrop,
  sortFiles,
  walkFolder,
  type Findings,
  type FolderHandle,
  type Found,
} from "./fs";
import { folderAccess, pinnedFiles, whenReconnected } from "./source";
import { probeDuration, readTags } from "./tags";

const get = useLibrary.getState;
const set = useLibrary.setState;

/** Folder scans leave out ringtones, voice notes and effects. */
const SHORTEST_SONG = 30;
const FLUSH_EVERY = 180;

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** Bumped when everything is cleared, so a running scan stops. */
let epoch = 0;
let queue: Promise<void> = Promise.resolve();
const inTurn = (job: () => Promise<void>) => (queue = queue.then(job, job));

async function pool<T>(items: T[], size: number, work: (item: T) => Promise<void>) {
  const iterator = items.values();
  await Promise.all(
    Array.from({ length: size }, async () => {
      for (const item of iterator) await work(item);
    }),
  );
}

/* ---- covers ---- */

const making = new Map<string, Promise<string | null>>();

async function keepCover(picture: Blob): Promise<string | null> {
  const id = await hashPicture(picture);
  if (coverCache.has(id)) return id;
  let job = making.get(id);
  if (!job) {
    job = makeCover(picture).then(async (made) => {
      if (!made) return null;
      const record = { id, thumb: made.thumb, colors: made.colors };
      coverCache.set(id, record);
      await save({ covers: [record], art: [{ id, blob: made.art }] }).catch(() => {});
      return id;
    });
    making.set(id, job);
    void job.finally(() => making.delete(id));
  }
  return job;
}

/* ---- reading songs ---- */

interface Candidate {
  key: string;
  found: Found;
  source: TrackSource;
  addedAt: number;
}

interface IngestResult {
  added: number;
  short: Candidate[];
}

async function ingest(
  list: Candidate[],
  art: Findings["art"],
  skipShort: boolean,
  persist: (songs: { track: Track; file: File }[]) => Promise<void>,
): Promise<IngestResult> {
  const started = epoch;
  const result: IngestResult = { added: 0, short: [] };
  let batch: { track: Track; file: File }[] = [];
  let done = 0;
  let flushed = performance.now();

  const flush = async () => {
    flushed = performance.now();
    if (started !== epoch) return;
    const ready = batch;
    batch = [];
    set((s) => {
      const tracks = ready.length ? new Map(s.tracks) : s.tracks;
      for (const { track } of ready) tracks.set(track.key, track);
      return { tracks, scan: s.scan && { ...s.scan, done, total: list.length } };
    });
    if (ready.length) await persist(ready).catch(() => {});
  };

  await pool(list, 4, async ({ key, found, source, addedAt }) => {
    if (started !== epoch) return;
    try {
      const file = await found.open();
      const { title, artist, album, genre, picture, recognised, ...tags } = await readTags(file, found.name);
      const duration = tags.duration || (await probeDuration(file));
      if (duration === null && !recognised) return; // only the file name says it is a song
      if (skipShort && duration && duration < SHORTEST_SONG) {
        result.short.push({ key, found, source, addedAt });
        return;
      }
      const image = picture ?? (await art.get(found.dir)?.().catch(() => null));
      const coverId = image ? await keepCover(image) : null;
      const haystack = buildHaystack(title, artist, album, genre);
      // No awaits from here on: `batch` is swapped out whenever another song triggers a flush.
      batch.push({
        file,
        track: {
          key,
          title,
          artist,
          album,
          genre,
          duration: duration ?? 0,
          addedAt,
          coverId,
          coverUrl: null,
          source,
          haystack,
        },
      });
      result.added++;
    } catch {
      // Unreadable file: leave it out.
    } finally {
      done++;
      if (performance.now() - flushed > FLUSH_EVERY) await flush();
    }
  });
  await flush();
  return result;
}

/* ---- folders ---- */

async function scanFolder(folder: FolderRecord, announce: boolean) {
  const started = epoch;
  const prefix = `local:${folder.id}:`;
  try {
    const { songs, art } = await walkFolder(folder.handle, (found) => {
      if (announce) set({ scan: { found, done: 0, total: 0 } });
    });
    if (started !== epoch) return;

    if (announce && !songs.length) {
      set((s) => ({ folders: s.folders.filter((f) => f.id !== folder.id) }));
      await remove({ folders: [folder.id] });
      toast(`در پوشهٔ «${folder.name}» آهنگی نبود. پوشهٔ دیگری را انتخاب کن.`);
      return;
    }

    const onDisk = new Set(songs.map((s) => prefix + s.path));
    await forget([...get().tracks.keys()].filter((key) => key.startsWith(prefix) && !onDisk.has(key)));

    const ignored = new Set(folder.ignored);
    const fresh: Candidate[] = [];
    await pool(
      songs.filter((s) => !get().tracks.has(prefix + s.path) && !ignored.has(s.path)),
      12,
      async (song) => {
        const file = await song.open().catch(() => null);
        if (!file) return;
        fresh.push({
          key: prefix + song.path,
          found: { ...song, open: () => Promise.resolve(file) },
          source: { kind: "folder", folderId: folder.id, path: song.path },
          addedAt: file.lastModified,
        });
      },
    );
    // Newest first, so rows arrive in the order they are shown.
    fresh.sort((a, b) => b.addedAt - a.addedAt);
    if (fresh.length) set({ scan: { found: songs.length, done: 0, total: fresh.length } });

    const { added, short } = await ingest(fresh, art, true, (ready) =>
      save({ tracks: ready.map((r) => r.track) }),
    );
    if (started !== epoch) return;

    if (short.length) {
      const updated = { ...folder, ignored: [...folder.ignored, ...short.map((c) => c.found.path)] };
      set((s) => ({ folders: s.folders.map((f) => (f.id === folder.id ? updated : f)) }));
      await save({ folders: [updated] });
    }
    if (announce) {
      const aside = short.length ? ` ${faCount(short.length)} صدای کوتاه را کنار گذاشتم.` : "";
      toast(added ? `${songCount(added)} پیدا شد.${aside}` : `آهنگ تازه‌ای در «${folder.name}» نبود.${aside}`);
    } else if (added) {
      toast(`${songCount(added)} تازه پیدا شد.`);
    }
  } catch {
    if (announce) toast(`پوشهٔ «${folder.name}» باز نشد. دوباره انتخابش کن.`);
  } finally {
    set({ scan: null });
  }
}

/** Likes and playlists follow a song when its folder is reached another way. */
function moveKeys(from: string, to: string) {
  const move = (key: string) => (key.startsWith(from) ? to + key.slice(from.length) : key);
  const liked = new Set([...get().liked].map(move));
  set({ liked });
  writeLocal("neva:liked", [...liked]);
  setPlaylists((all) => all.map((p) => ({ ...p, trackKeys: p.trackKeys.map(move) })));
}

async function connectFolder(handle: FolderHandle) {
  let folder: FolderRecord = { id: newId(), name: handle.name, handle, ignored: [] };
  for (const known of get().folders) {
    const inside = await known.handle.resolve(handle).catch(() => null);
    if (inside) {
      // The same folder again, or one that a connected folder already covers.
      folder = inside.length ? known : { ...known, handle };
      break;
    }
    const covers = await handle.resolve(known.handle).catch(() => null);
    if (covers) {
      moveKeys(`local:${known.id}:`, `local:${folder.id}:${covers.join("/")}/`);
      await disconnectFolder(known.id);
    }
  }
  const connected = folder;
  set((s) => ({
    folders: [...s.folders.filter((f) => f.id !== connected.id), connected],
    collection: "device",
    query: "",
    scan: { found: 0, done: 0, total: 0 },
  }));
  await save({ folders: [connected] }).catch(() => {});
  await inTurn(() => scanFolder(connected, true));
}

let refreshedAt = 0;
/** Looks for songs added or deleted since last time, in every folder we may still read. */
export function refreshFolders(force = false) {
  if (!force && Date.now() - refreshedAt < 60_000) return;
  refreshedAt = Date.now();
  for (const { id } of get().folders) {
    void inTurn(async () => {
      const folder = get().folders.find((f) => f.id === id);
      if (folder && (await folderAccess(folder.handle)) === "granted") await scanFolder(folder, false);
    });
  }
}

export async function disconnectFolder(id: string) {
  set((s) => ({ folders: s.folders.filter((f) => f.id !== id) }));
  await remove({ folders: [id] });
  await forget([...get().tracks.keys()].filter((key) => key.startsWith(`local:${id}:`)));
  await pruneCovers();
}

/* ---- single files, and folders in browsers that cannot remember them ---- */

async function importFiles(files: File[], fromFolder: boolean) {
  const { songs, art } = sortFiles(files);
  if (!songs.length) {
    toast(
      fromFolder
        ? "در این پوشه آهنگی نبود. پوشهٔ دیگری را انتخاب کن."
        : "این فایل‌ها آهنگ نیستند. MP3، M4A، FLAC، WAV یا OGG انتخاب کن.",
    );
    return;
  }
  set({ collection: "device", query: "", scan: { found: songs.length, done: 0, total: songs.length } });

  await inTurn(async () => {
    const candidates: Candidate[] = [];
    for (const song of songs) {
      const file = await song.open();
      const id = fromFolder ? `d:${song.path}` : `u:${song.name}:${file.size}:${file.lastModified}`;
      pinnedFiles.set(id, file);
      if (get().tracks.has(`local:${id}`)) continue;
      candidates.push({
        key: `local:${id}`,
        found: song,
        source: { kind: "file", fileId: id },
        addedAt: fromFolder ? file.lastModified : Date.now(),
      });
    }
    candidates.sort((a, b) => b.addedAt - a.addedAt);

    void navigator.storage?.persist?.().catch(() => false);
    let room = await freeSpace();
    let homeless = 0;
    const { added, short } = await ingest(candidates, art, fromFolder, async (ready) => {
      for (const { track, file } of ready) {
        const id = (track.source as { fileId: string }).fileId;
        try {
          if (file.size > room) throw new Error("full");
          await save({ files: [{ id, blob: file }], tracks: [track] });
          room -= file.size;
        } catch {
          homeless++;
        }
      }
    });
    set({ scan: null });
    if (homeless) {
      toast(`${songCount(added)} اضافه شد. برای ${faCount(homeless)} تا جا نبود و فقط تا بستن صفحه می‌مانند.`);
    } else if (added) {
      const aside = short.length ? ` ${faCount(short.length)} صدای کوتاه را کنار گذاشتم.` : "";
      toast(`${songCount(added)} اضافه شد.${aside}`);
    } else {
      toast(short.length ? "همهٔ فایل‌ها کوتاه‌تر از سی ثانیه بودند." : "این آهنگ‌ها از قبل در فهرست بودند.");
    }
  });
}

/* ---- what the buttons call ---- */

export async function findMusic() {
  try {
    const mode = folderMode();
    if (mode === "handle") {
      const handle = await pickFolder();
      if (handle) await connectFolder(handle);
    } else {
      const files = await pickWithInput(mode === "directory");
      if (files.length) await importFiles(files, mode === "directory");
    }
  } catch {
    toast("پنجرهٔ انتخاب پوشه باز نشد. «انتخاب چند فایل» را امتحان کن.");
  }
}

export async function addFiles() {
  const files = await pickWithInput(false);
  if (files.length) await importFiles(files, false);
}

export async function acceptDrop(data: DataTransfer) {
  const { folders, files } = await readDrop(data);
  for (const folder of folders) await connectFolder(folder);
  if (files.length) await importFiles(files, files.some((f) => f.webkitRelativePath));
}

/* ---- removing ---- */

async function forget(keys: string[]) {
  if (!keys.length) return;
  const gone = new Set(keys);
  const files = keys.flatMap((key) => {
    const source = findTrack(key)?.source;
    return source?.kind === "file" ? source.fileId : [];
  });
  set((s) => ({ tracks: new Map([...s.tracks].filter(([key]) => !gone.has(key))) }));
  await remove({ tracks: keys, files }).catch(() => {});
}

const pruneCovers = () =>
  dropCovers(new Set([...get().tracks.values()].flatMap((t) => t.coverId ?? []))).catch(() => {});

const setIgnored = (folderId: string, change: (paths: string[]) => string[]) => {
  const folder = get().folders.find((f) => f.id === folderId);
  if (!folder) return Promise.resolve();
  const updated = { ...folder, ignored: change(folder.ignored) };
  set((s) => ({ folders: s.folders.map((f) => (f.id === folderId ? updated : f)) }));
  return save({ folders: [updated] });
};

/** Takes a song off the list. The file on the device is never touched. */
export async function removeTrack(track: Track) {
  const { source } = track;
  const blob =
    source.kind === "file"
      ? (pinnedFiles.get(source.fileId) ?? (await getOne("files", source.fileId))?.blob)
      : undefined;
  await forget([track.key]);
  if (source.kind === "folder") await setIgnored(source.folderId, (paths) => [...paths, source.path]);

  toast(`«${track.title}» از فهرست برداشته شد.`, {
    label: "برگردان",
    run: async () => {
      if (source.kind === "folder") {
        await setIgnored(source.folderId, (paths) => paths.filter((p) => p !== source.path));
      }
      set((s) => ({ tracks: new Map(s.tracks).set(track.key, track) }));
      await save({
        tracks: [track],
        files: source.kind === "file" && blob ? [{ id: source.fileId, blob }] : [],
      });
    },
  });
}

export async function clearDevice() {
  epoch++;
  set({ tracks: new Map(), folders: [], liked: new Set(), myPlaylists: [], scan: null, collection: "device", query: "" });
  for (const key of ["neva:liked", "neva:upl", "neva:last", "neva:recent"]) writeLocal(key, null);
  pinnedFiles.clear();
  await dropCovers(new Set());
  await clearEverything();
}

/** The player learns the real length once a song is loaded. */
export function setDuration(key: string, duration: number) {
  const track = get().tracks.get(key);
  if (!track || Math.abs(track.duration - duration) < 1.5) return;
  const updated = { ...track, duration };
  set((s) => ({ tracks: new Map(s.tracks).set(key, updated) }));
  void save({ tracks: [updated] }).catch(() => {});
}

/* ---- likes and playlists ---- */

export function toggleLike(key: string) {
  const liked = new Set(get().liked);
  const adding = !liked.delete(key);
  if (adding) liked.add(key);
  set({ liked });
  writeLocal("neva:liked", [...liked]);
  if (key.startsWith("server:")) {
    void fetch(`/api/tracks/${key.slice(7)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "like", delta: adding ? 1 : -1 }),
    }).catch(() => {});
  }
}

function setPlaylists(change: (playlists: MyPlaylist[]) => MyPlaylist[]) {
  const myPlaylists = change(get().myPlaylists);
  set({ myPlaylists });
  writeLocal("neva:upl", myPlaylists);
}

export function createPlaylist(title: string, keys: string[] = []) {
  const playlist: MyPlaylist = { id: newId(), title, description: "", trackKeys: keys, createdAt: Date.now() };
  setPlaylists((all) => [...all, playlist]);
  return playlist;
}

export function deletePlaylist(id: string) {
  if (get().collection === `mine:${id}`) set({ collection: "device" });
  setPlaylists((all) => all.filter((p) => p.id !== id));
}

export const togglePlaylistTrack = (id: string, key: string) =>
  setPlaylists((all) =>
    all.map((p) =>
      p.id === id
        ? { ...p, trackKeys: p.trackKeys.includes(key) ? p.trackKeys.filter((k) => k !== key) : [...p.trackKeys, key] }
        : p,
    ),
  );

export function setSort(sort: SortKey) {
  set({ sort });
  writeLocal("neva:sort", sort);
}

/* ---- start-up ---- */

const fromServer = (t: ServerTrack): Track => ({
  key: `server:${t.id}`,
  title: t.title,
  artist: t.artist,
  album: t.album,
  genre: t.genre,
  duration: t.duration,
  addedAt: Date.parse(t.createdAt) || 0,
  coverId: null,
  coverUrl: t.coverUrl || null,
  source: { kind: "url", url: t.fileUrl },
  haystack: buildHaystack(t.title, t.artist, t.album, t.genre),
});

export async function loadSite() {
  try {
    const [songs, lists] = await Promise.all([
      fetch("/api/tracks").then((r) => r.json() as Promise<{ tracks: ServerTrack[] }>),
      fetch("/api/playlists").then((r) => r.json() as Promise<{ playlists: ServerPlaylist[] }>),
    ]);
    set({
      site: new Map(songs.tracks.map((t) => [`server:${t.id}`, fromServer(t)])),
      sitePlaylists: lists.playlists
        .filter((p) => p.isFeatured && p.tracks.length)
        .map((p) => ({ id: p.id, title: p.title, trackKeys: p.tracks.map((t) => `server:${t.id}`) })),
    });
  } catch {
    // Offline: the device's own songs still work.
  }
}

/** Songs uploaded with the first version of the site move into the new library. */
async function adoptLegacyUploads(uploads: LegacyRecord[]) {
  for (const [i, old] of uploads.entries()) {
    const known = old.artist && old.artist !== "هنرمند ناشناس" ? `${old.artist} - ${old.title}` : old.title;
    const { title, artist, album, genre, duration, picture } = await readTags(old.audio, `${known}.mp3`);
    const cover = picture ?? old.cover;
    const track: Track = {
      key: `local:${old.id}`,
      title,
      artist,
      album,
      genre,
      duration,
      addedAt: old.createdAt,
      coverId: cover ? await keepCover(cover) : null,
      coverUrl: null,
      source: { kind: "file", fileId: old.id },
      haystack: buildHaystack(title, artist, album, genre),
    };
    pinnedFiles.set(old.id, old.audio);
    await save({ files: [{ id: old.id, blob: old.audio }], tracks: [track] });
    await remove({ "user-tracks": [old.id] });
    set((s) => ({
      tracks: new Map(s.tracks).set(track.key, track),
      scan: { found: uploads.length, done: i + 1, total: uploads.length },
    }));
  }
}

export async function openLibrary() {
  set({
    liked: new Set(readLocal<string[]>("neva:liked", [])),
    myPlaylists: readLocal<MyPlaylist[]>("neva:upl", []),
    sort: readLocal<SortKey>("neva:sort", "added"),
  });
  let uploads: LegacyRecord[] = [];
  try {
    const [tracks, covers, folders, legacy] = await Promise.all([
      getAll("tracks"),
      getAll("covers"),
      getAll("folders"),
      getAll("user-tracks"),
    ]);
    uploads = legacy;
    for (const cover of covers) coverCache.set(cover.id, cover);
    set({
      folders,
      tracks: new Map(
        tracks.map((t) => [t.key, { ...t, haystack: buildHaystack(t.title, t.artist, t.album, t.genre) }]),
      ),
    });
  } catch {
    // Storage is blocked (some private windows): songs still work until the page closes.
  }
  const waiting = uploads.length;
  set({ ready: true, scan: waiting ? { found: waiting, done: 0, total: waiting } : null });
  if (waiting) {
    void inTurn(() =>
      adoptLegacyUploads(uploads)
        .catch(() => {})
        .finally(() => set({ scan: null })),
    );
  }

  whenReconnected(() => refreshFolders(true));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refreshFolders();
  });
  refreshFolders(true);

  if ([...get().tracks.values()].some((t) => t.source.kind === "file")) {
    for (const { id, blob } of await getAll("files").catch(() => [])) pinnedFiles.set(id, blob);
  }
}
