export type TrackSource =
  | { kind: "folder"; folderId: string; path: string }
  | { kind: "file"; fileId: string }
  | { kind: "url"; url: string };

export interface Track {
  /** "local:…" for songs on this device, "server:…" for songs the admin published. */
  key: string;
  title: string;
  artist: string;
  album: string;
  genre: string;
  /** Seconds. 0 until it is known. */
  duration: number;
  addedAt: number;
  coverId: string | null;
  coverUrl: string | null;
  source: TrackSource;
  /** Normalised title, artist, album and genre. Used by search. */
  haystack: string;
}

export interface MyPlaylist {
  id: string;
  title: string;
  description: string;
  trackKeys: string[];
  createdAt: number;
}

export interface SitePlaylist {
  id: number;
  title: string;
  trackKeys: string[];
}

export type SortKey = "added" | "title" | "artist";

/* Shapes returned by the API */

export interface ServerTrack {
  id: number;
  title: string;
  artist: string;
  album: string;
  genre: string;
  duration: number;
  fileUrl: string;
  coverUrl: string;
  playCount: number;
  likeCount: number;
  createdAt: string;
}

export interface ServerPlaylist {
  id: number;
  title: string;
  description: string;
  isFeatured: boolean;
  tracks: ServerTrack[];
}
