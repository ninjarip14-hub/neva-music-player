import { useDeferredValue, useMemo } from "react";
import { create } from "zustand";
import { useShallow } from "zustand/react/shallow";
import type { FolderRecord } from "@/lib/library/db";
import { collator, searchTerms } from "@/lib/text";
import type { MyPlaylist, SitePlaylist, SortKey, Track } from "@/lib/types";

export interface Scan {
  found: number;
  done: number;
  total: number;
}

interface LibraryState {
  ready: boolean;
  /** Songs on this device. */
  tracks: Map<string, Track>;
  /** Songs published by the admin. */
  site: Map<string, Track>;
  folders: FolderRecord[];
  sitePlaylists: SitePlaylist[];
  myPlaylists: MyPlaylist[];
  liked: Set<string>;
  scan: Scan | null;
  /** "device" | "liked" | "site" | "site:<id>" | "mine:<id>" */
  collection: string;
  query: string;
  sort: SortKey;
}

export const useLibrary = create<LibraryState>()(() => ({
  ready: false,
  tracks: new Map(),
  site: new Map(),
  folders: [],
  sitePlaylists: [],
  myPlaylists: [],
  liked: new Set(),
  scan: null,
  collection: "device",
  query: "",
  sort: "added",
}));

export function findTrack(key: string): Track | undefined {
  const { tracks, site } = useLibrary.getState();
  return tracks.get(key) ?? site.get(key);
}

type Lists = Pick<
  LibraryState,
  "tracks" | "site" | "sitePlaylists" | "myPlaylists" | "liked" | "collection" | "sort"
>;

const ORDER: Record<SortKey, (a: Track, b: Track) => number> = {
  added: (a, b) => b.addedAt - a.addedAt || collator.compare(a.title, b.title),
  title: (a, b) => collator.compare(a.title, b.title),
  artist: (a, b) =>
    Number(!a.artist) - Number(!b.artist) ||
    collator.compare(a.artist, b.artist) ||
    collator.compare(a.album, b.album) ||
    collator.compare(a.title, b.title),
};

/** Playlists keep the order they were made in. */
export const isPlaylist = (collection: string) => collection.includes(":");

function tracksIn(lists: Lists): Track[] {
  const { collection, tracks, site } = lists;
  const resolve = (keys: Iterable<string> = []) =>
    [...keys].flatMap((key) => tracks.get(key) ?? site.get(key) ?? []);
  if (collection === "liked") return resolve(lists.liked);
  if (collection === "site") return [...site.values()];
  if (collection.startsWith("site:")) {
    return resolve(lists.sitePlaylists.find((p) => `site:${p.id}` === collection)?.trackKeys);
  }
  if (collection.startsWith("mine:")) {
    return resolve(lists.myPlaylists.find((p) => `mine:${p.id}` === collection)?.trackKeys);
  }
  return [...tracks.values()];
}

export function listKeys(lists: Lists, query = ""): string[] {
  const terms = searchTerms(query);
  let list = tracksIn(lists);
  if (terms.length) list = list.filter((t) => terms.every((term) => t.haystack.includes(term)));
  if (!isPlaylist(lists.collection)) list.sort(ORDER[lists.sort]);
  return list.map((t) => t.key);
}

export function useVisibleKeys(): string[] {
  const lists = useLibrary(
    useShallow((s) => ({
      tracks: s.tracks,
      site: s.site,
      sitePlaylists: s.sitePlaylists,
      myPlaylists: s.myPlaylists,
      liked: s.liked,
      collection: s.collection,
      sort: s.sort,
    })),
  );
  const query = useDeferredValue(useLibrary((s) => s.query));
  return useMemo(() => listKeys(lists, query), [lists, query]);
}
