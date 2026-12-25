import type { Track } from "@/lib/types";
import type { FolderHandle } from "./fs";

/** Everything here stays in this browser. Nothing in this file talks to the server. */

export interface CoverRecord {
  id: string;
  thumb: Blob;
  colors: string[];
}
export interface FolderRecord {
  id: string;
  name: string;
  handle: FolderHandle;
  /** Paths left out on purpose: short sounds and songs the user removed. */
  ignored: string[];
}
export interface BlobRecord {
  id: string;
  blob: Blob;
}
/** Uploads made with the first version of the site. */
export interface LegacyRecord {
  id: string;
  title: string;
  artist: string;
  audio: Blob;
  cover: Blob | null;
  createdAt: number;
}

interface Schema {
  tracks: Track;
  covers: CoverRecord;
  art: BlobRecord;
  folders: FolderRecord;
  files: BlobRecord;
  "user-tracks": LegacyRecord;
}
type StoreName = keyof Schema;

const NAME = "neva-music-db";
const VERSION = 2;

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      const ensure = (name: StoreName, keyPath: string) => {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath });
      };
      ensure("user-tracks", "id");
      ensure("tracks", "key");
      ensure("covers", "id");
      ensure("art", "id");
      ensure("folders", "id");
      ensure("files", "id");
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        opening = null;
      };
      resolve(db);
    };
    request.onerror = () => {
      opening = null;
      reject(request.error);
    };
  });
  return opening;
}

async function transact<T>(
  stores: StoreName[],
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => IDBRequest<T> | void,
): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(stores, mode);
    const request = work(tx);
    tx.oncomplete = () => resolve((request ? request.result : undefined) as T);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const getAll = <S extends StoreName>(store: S) =>
  transact<Schema[S][]>([store], "readonly", (tx) => tx.objectStore(store).getAll());

export const getOne = <S extends StoreName>(store: S, id: string) =>
  transact<Schema[S] | undefined>([store], "readonly", (tx) => tx.objectStore(store).get(id));

/** Writes to several stores in one transaction, so a song is never saved without its file. */
export function save(changes: { [S in StoreName]?: Schema[S][] }): Promise<void> {
  const stores = (Object.keys(changes) as StoreName[]).filter((s) => changes[s]?.length);
  if (!stores.length) return Promise.resolve();
  return transact<void>(stores, "readwrite", (tx) => {
    for (const store of stores) for (const value of changes[store]!) tx.objectStore(store).put(value);
  });
}

export function remove(changes: { [S in StoreName]?: string[] }): Promise<void> {
  const stores = (Object.keys(changes) as StoreName[]).filter((s) => changes[s]?.length);
  if (!stores.length) return Promise.resolve();
  return transact<void>(stores, "readwrite", (tx) => {
    for (const store of stores) for (const id of changes[store]!) tx.objectStore(store).delete(id);
  });
}

export const clearEverything = () =>
  transact<void>(["tracks", "covers", "art", "folders", "files", "user-tracks"], "readwrite", (tx) => {
    for (const store of [...tx.objectStoreNames]) tx.objectStore(store).clear();
  });

export async function freeSpace(): Promise<number> {
  try {
    const { quota = 0, usage = 0 } = await navigator.storage.estimate();
    return Math.max(0, quota - usage) * 0.9;
  } catch {
    return Infinity;
  }
}
