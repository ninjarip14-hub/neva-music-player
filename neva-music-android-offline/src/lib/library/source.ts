import { findTrack, useLibrary } from "@/stores/library";
import type { Track } from "@/lib/types";
import { getOne } from "./db";
import { fileAt, type FolderHandle } from "./fs";

export class AccessDenied extends Error {}
export class MissingFile extends Error {}

/** Files already in hand, by track key. */
const opened = new Map<string, Blob>();
const MAX_OPENED = 160;

/** Files picked one by one stay open for the whole visit; folder songs can always be reopened. */
export const pinnedFiles = new Map<string, Blob>();

function remember(key: string, file: Blob) {
  opened.delete(key);
  opened.set(key, file);
  if (opened.size > MAX_OPENED) opened.delete(opened.keys().next().value!);
}

export const folderAccess = async (handle: FolderHandle): Promise<PermissionState> =>
  handle.queryPermission ? handle.queryPermission({ mode: "read" }) : "granted";

let onReconnect = () => {};
/** Called after the visitor allows a remembered folder again. */
export const whenReconnected = (run: () => void) => {
  onReconnect = run;
};

async function openFromFolder(key: string, folderId: string, path: string): Promise<Blob> {
  const folder = useLibrary.getState().folders.find((f) => f.id === folderId);
  if (!folder) throw new MissingFile();
  if ((await folderAccess(folder.handle)) !== "granted") {
    const answer = await folder.handle.requestPermission!({ mode: "read" }).catch(() => "denied" as const);
    if (answer !== "granted") throw new AccessDenied();
    onReconnect();
  }
  try {
    const file = await fileAt(folder.handle, path);
    remember(key, file);
    return file;
  } catch {
    throw new MissingFile();
  }
}

/** Answers without waiting when it can: Safari only allows play() inside the click itself. */
export function sourceFor(track: Track): string | Blob | Promise<string | Blob> {
  const { source, key } = track;
  if (source.kind === "url") return source.url;
  if (source.kind === "file") {
    const file = pinnedFiles.get(source.fileId);
    if (file) return file;
    return getOne("files", source.fileId).then((record) => {
      if (!record) throw new MissingFile();
      return record.blob;
    });
  }
  return opened.get(key) ?? openFromFolder(key, source.folderId, source.path);
}

/** Forget an opened copy, e.g. because the file changed on disk after it was opened. */
export const forgetOpened = (key: string) => opened.delete(key);

/**
 * Chrome can take folder access back while the tab sits in the background.
 * Files that are already open stay readable, so the coming songs are opened early.
 */
export async function keepAhead(keys: string[]) {
  for (const key of keys) {
    const source = findTrack(key)?.source;
    if (source?.kind !== "folder" || opened.has(key)) continue;
    const folder = useLibrary.getState().folders.find((f) => f.id === source.folderId);
    if (!folder || (await folderAccess(folder.handle)) !== "granted") return;
    try {
      remember(key, await fileAt(folder.handle, source.path));
    } catch {
      // Reported when its turn comes.
    }
  }
}
