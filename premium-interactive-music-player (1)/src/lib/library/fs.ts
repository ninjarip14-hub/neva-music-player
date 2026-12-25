/** The parts of the File System Access API this app uses (not in TypeScript's DOM lib yet). */
export interface SongHandle {
  kind: "file";
  name: string;
  getFile(): Promise<File>;
}

export interface FolderHandle {
  kind: "directory";
  name: string;
  values(): AsyncIterable<SongHandle | FolderHandle>;
  getDirectoryHandle(name: string): Promise<FolderHandle>;
  getFileHandle(name: string): Promise<SongHandle>;
  /** Path from this folder to `other`: [] when they are the same, null when `other` is elsewhere. */
  resolve(other: FolderHandle): Promise<string[] | null>;
  queryPermission?(options: { mode: "read" }): Promise<PermissionState>;
  requestPermission?(options: { mode: "read" }): Promise<PermissionState>;
}

type PickerWindow = Window & {
  showDirectoryPicker?: (options: { id: string; startIn: string; mode: "read" }) => Promise<FolderHandle>;
};

/**
 * handle:    the browser can remember a folder and read it again next time (Chrome, Edge)
 * directory: a folder can be chosen, but only as a one-off list of files (Firefox, Safari)
 * files:     only individual files can be chosen (older phones)
 */
export type FolderMode = "handle" | "directory" | "files";

function inForeignFrame(): boolean {
  try {
    return window.top?.location.origin !== window.location.origin;
  } catch {
    return true;
  }
}

export function folderMode(): FolderMode {
  // Browsers refuse showDirectoryPicker inside another site's frame.
  if ((window as PickerWindow).showDirectoryPicker && !inForeignFrame()) return "handle";
  const ua = navigator.userAgent;
  const ios = /iP(hone|ad|od)/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (ios) return Number(/Version\/(\d+\.\d+)/.exec(ua)?.[1] ?? 0) >= 18.4 ? "directory" : "files";
  if (/Android/.test(ua)) return "files";
  return "webkitdirectory" in HTMLInputElement.prototype ? "directory" : "files";
}

export async function pickFolder(): Promise<FolderHandle | null> {
  try {
    return await (window as PickerWindow).showDirectoryPicker!({ id: "neva-music", startIn: "music", mode: "read" });
  } catch (error) {
    if ((error as DOMException).name === "AbortError") return null;
    throw error;
  }
}

export const AUDIO_ACCEPT = "audio/*,.mp3,.m4a,.aac,.flac,.wav,.ogg,.oga,.opus";

export function pickWithInput(directory: boolean): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.hidden = true;
    if (directory) input.webkitdirectory = true;
    else input.accept = AUDIO_ACCEPT;
    const finish = (files: File[]) => {
      input.remove();
      resolve(files);
    };
    input.addEventListener("change", () => finish([...(input.files ?? [])]));
    input.addEventListener("cancel", () => finish([]));
    document.body.append(input);
    input.click();
  });
}

/* ---- finding songs inside a folder ---- */

const SONG = /\.(mp3|m4a|aac|flac|wav|ogg|oga|opus)$/i;
const FOLDER_ART = /^(cover|folder|front|album|albumart.*)\.(jpe?g|png|webp)$/i;
const SKIP_FOLDER =
  /^[.$]|^(node_modules|windows|program files.*|programdata|appdata|system volume information)$/i;
const MAX_DEPTH = 16;

export const isSong = (name: string) => SONG.test(name) && !name.startsWith(".");

export interface Found {
  path: string;
  name: string;
  dir: string;
  open: () => Promise<File>;
}

export interface Findings {
  songs: Found[];
  /** cover.jpg / folder.jpg next to the songs, by directory. */
  art: Map<string, () => Promise<File>>;
}

export async function walkFolder(root: FolderHandle, onProgress: (songs: number) => void): Promise<Findings> {
  const songs: Found[] = [];
  const art: Findings["art"] = new Map();
  const queue = [{ handle: root, path: "", depth: 0 }];

  while (queue.length) {
    const { handle, path, depth } = queue.shift()!;
    try {
      for await (const entry of handle.values()) {
        const entryPath = path ? `${path}/${entry.name}` : entry.name;
        if (entry.kind === "directory") {
          if (depth < MAX_DEPTH && !SKIP_FOLDER.test(entry.name)) {
            queue.push({ handle: entry, path: entryPath, depth: depth + 1 });
          }
        } else if (isSong(entry.name)) {
          songs.push({ path: entryPath, name: entry.name, dir: path, open: () => entry.getFile() });
        } else if (FOLDER_ART.test(entry.name)) {
          art.set(path, () => entry.getFile());
        }
      }
    } catch (error) {
      // An unreadable sub-folder is skipped; an unreadable root is a real failure.
      if (handle === root) throw error;
    }
    onProgress(songs.length);
  }
  return { songs, art };
}

export function sortFiles(files: File[]): Findings {
  const songs: Found[] = [];
  const art: Findings["art"] = new Map();
  for (const file of files) {
    const path = file.webkitRelativePath || file.name;
    // The first part is the folder that was chosen; anything below it follows the same rules as a scan.
    if (path.split("/").slice(1, -1).some((part) => SKIP_FOLDER.test(part))) continue;
    const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
    const open = () => Promise.resolve(file);
    if (isSong(file.name)) songs.push({ path, name: file.name, dir, open });
    else if (FOLDER_ART.test(file.name)) art.set(dir, open);
  }
  return { songs, art };
}

export async function fileAt(root: FolderHandle, path: string): Promise<File> {
  const parts = path.split("/");
  const name = parts.pop()!;
  let dir = root;
  for (const part of parts) dir = await dir.getDirectoryHandle(part);
  return (await dir.getFileHandle(name)).getFile();
}

/* ---- drag and drop ---- */

type DropItem = DataTransferItem & { getAsFileSystemHandle?: () => Promise<FolderHandle | SongHandle | null> };

async function filesInEntry(entry: FileSystemEntry, prefix: string): Promise<File[]> {
  if (entry.isFile) {
    return new Promise((resolve) => {
      (entry as FileSystemFileEntry).file(
        (file) => {
          if (prefix) Object.defineProperty(file, "webkitRelativePath", { value: `${prefix}/${file.name}` });
          resolve([file]);
        },
        () => resolve([]),
      );
    });
  }
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  const children: FileSystemEntry[] = [];
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve) => reader.readEntries(resolve, () => resolve([])));
    if (!batch.length) break;
    children.push(...batch);
  }
  const path = prefix ? `${prefix}/${entry.name}` : entry.name;
  return (await Promise.all(children.map((child) => filesInEntry(child, path)))).flat();
}

/** Must be called synchronously from the drop event: the items expire right after it. */
export async function readDrop(data: DataTransfer): Promise<{ folders: FolderHandle[]; files: File[] }> {
  const items = [...data.items].filter((item) => item.kind === "file") as DropItem[];
  const jobs = items.map((item) => {
    const entry = item.webkitGetAsEntry();
    if (entry?.isDirectory && item.getAsFileSystemHandle && !inForeignFrame()) {
      return item.getAsFileSystemHandle().then((handle) => ({ folders: [handle as FolderHandle], files: [] }));
    }
    const file = item.getAsFile();
    if (entry?.isDirectory) return filesInEntry(entry, "").then((files) => ({ folders: [], files }));
    return Promise.resolve({ folders: [], files: file ? [file] : [] });
  });
  const results = await Promise.all(jobs);
  return { folders: results.flatMap((r) => r.folders), files: results.flatMap((r) => r.files) };
}
