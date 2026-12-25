import { repairText } from "./encoding";

export interface Tags {
  title: string;
  artist: string;
  album: string;
  genre: string;
  /** Seconds. 0 when the file does not say. */
  duration: number;
  picture: Blob | null;
  /** False when nothing in the file looks like audio. */
  recognised: boolean;
}

/** "[SiteName.com]" and "www.site.ir" that download sites stamp into tags. */
const SITE_STAMP =
  /[[({]\s*(?:www\.)?[a-z0-9-]{2,}\.(?:com|ir|net|org|info|me|co|top|xyz)\s*[\])}]|\bwww\.[a-z0-9-]+\.[a-z]{2,4}\b/gi;

function clean(value: string | undefined): string {
  if (!value) return "";
  const text = repairText(value.replace(/\0/g, "")).trim();
  const bare = text.replace(SITE_STAMP, "").replace(/\s{2,}/g, " ").replace(/^[\s|\-–]+|[\s|\-–]+$/g, "");
  return bare || text;
}

/** "03 - Artist - Title [320].mp3" → { artist, title } */
export function fromFilename(name: string): { title: string; artist: string } {
  const base = clean(
    name
      .replace(/\.[^.]+$/, "")
      .replace(/_+/g, " ")
      .replace(/[[(]\s*(?:64|96|128|192|256|320)\s*(?:k|kbps)?\s*[\])]/gi, " ")
      .replace(/\b(?:64|96|128|192|256|320)\s*(?:k|kbps)\b/gi, " ")
      .replace(/^\s*\d{1,3}\s*[.\-–)]\s*/, ""),
  );
  const [artist, ...rest] = base.split(/\s+[-–—]\s+/);
  return rest.length ? { artist, title: rest.join(" - ") } : { artist: "", title: base || name };
}

/** Reads the file's own tags. Only the needed slices are read, never the whole song. */
export async function readTags(file: Blob, name: string): Promise<Tags> {
  const guess = fromFilename(name);
  try {
    const { parseBlob, selectCover } = await import("music-metadata");
    const { common, format } = await parseBlob(file, { duration: false });
    const picture = selectCover(common.picture);
    return {
      title: clean(common.title) || guess.title,
      artist: clean(common.artist ?? common.albumArtist) || guess.artist,
      album: clean(common.album),
      genre: clean(common.genres?.[0]),
      duration: format.duration && Number.isFinite(format.duration) ? format.duration : 0,
      picture: picture ? new Blob([new Uint8Array(picture.data)], { type: picture.format }) : null,
      recognised: Boolean(format.duration || format.codec || common.title),
    };
  } catch {
    return { ...guess, album: "", genre: "", duration: 0, picture: null, recognised: false };
  }
}

/** Asks the browser itself. Seconds, or null when it cannot open the file. */
export function probeDuration(file: Blob): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    const finish = (seconds: number | null) => {
      clearTimeout(timer);
      audio.onloadedmetadata = audio.onerror = null;
      audio.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(seconds);
    };
    const timer = setTimeout(() => finish(null), 6000);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => finish(Number.isFinite(audio.duration) ? audio.duration : 0);
    audio.onerror = () => finish(null);
    audio.src = url;
  });
}
