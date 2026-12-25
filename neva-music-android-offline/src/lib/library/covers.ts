import { getOne, remove, type CoverRecord } from "./db";

/** Every cover's thumbnail and colours. Loaded once at start, added to while scanning. */
export const coverCache = new Map<string, CoverRecord>();

const thumbs = new Map<string, string>();
const arts = new Map<string, Promise<string | null>>();
const MAX_ARTS = 10;

export function thumbUrl(id: string): string | null {
  const known = thumbs.get(id);
  if (known) return known;
  const record = coverCache.get(id);
  if (!record) return null;
  const url = URL.createObjectURL(record.thumb);
  thumbs.set(id, url);
  return url;
}

/** Full-size artwork is read from disk only when a song is on stage. */
export function artUrl(id: string): Promise<string | null> {
  const known = arts.get(id);
  arts.delete(id);
  const job =
    known ??
    getOne("art", id)
      .then((record) => (record ? URL.createObjectURL(record.blob) : null))
      .catch(() => null);
  arts.set(id, job);
  if (arts.size > MAX_ARTS) {
    const [oldest, stale] = arts.entries().next().value!;
    arts.delete(oldest);
    void stale.then((url) => url && URL.revokeObjectURL(url));
  }
  return job;
}

export function dropCovers(keep: Set<string>) {
  const unused = [...coverCache.keys()].filter((id) => !keep.has(id));
  for (const id of unused) {
    coverCache.delete(id);
    const url = thumbs.get(id);
    if (url) URL.revokeObjectURL(url);
    thumbs.delete(id);
    arts.delete(id);
  }
  return remove({ covers: unused, art: unused });
}
