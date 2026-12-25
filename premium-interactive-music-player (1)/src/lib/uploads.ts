import { randomUUID } from "crypto";
import { createWriteStream } from "fs";
import { mkdir, unlink } from "fs/promises";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import type { ReadableStream as NodeWebStream } from "stream/web";

/**
 * Lives outside /public on purpose: Next only serves files that were in /public
 * when the server started, so anything uploaded later would be a 404.
 */
const ROOT = process.env.UPLOAD_DIR ?? path.join(/* turbopackIgnore: true */ process.cwd(), "storage");

export type UploadKind = "audio" | "covers";

const TYPES: Record<UploadKind, Record<string, string>> = {
  audio: {
    mp3: "audio/mpeg",
    m4a: "audio/mp4",
    aac: "audio/aac",
    flac: "audio/flac",
    wav: "audio/wav",
    ogg: "audio/ogg",
    oga: "audio/ogg",
    opus: "audio/ogg",
  },
  covers: { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" },
};

const LIMITS: Record<UploadKind, number> = { audio: 60 * 1024 * 1024, covers: 8 * 1024 * 1024 };

const extensionOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

export function locate(kind: string, name: string): { file: string; type: string } | null {
  if (kind !== "audio" && kind !== "covers") return null;
  const type = TYPES[kind][extensionOf(name)];
  if (!type || !/^[a-z0-9-]+\.[a-z0-9]+$/i.test(name)) return null;
  return { file: path.join(ROOT, kind, name), type };
}

/** Returns the public URL, or a message explaining why the file was refused. */
export async function storeUpload(kind: UploadKind, file: File): Promise<{ url: string } | { error: string }> {
  const extension = extensionOf(file.name);
  if (!TYPES[kind][extension]) {
    return {
      error: kind === "audio" ? "فایل باید MP3، M4A، FLAC، WAV یا OGG باشد." : "کاور باید JPG، PNG یا WebP باشد.",
    };
  }
  if (file.size > LIMITS[kind]) {
    return { error: kind === "audio" ? "فایل بزرگ‌تر از ۶۰ مگابایت است." : "کاور بزرگ‌تر از ۸ مگابایت است." };
  }
  const name = `${Date.now().toString(36)}-${randomUUID().slice(0, 8)}.${extension}`;
  const folder = path.join(ROOT, kind);
  await mkdir(folder, { recursive: true });
  await pipeline(Readable.fromWeb(file.stream() as NodeWebStream), createWriteStream(path.join(folder, name)));
  return { url: `/api/media/${kind}/${name}` };
}

/** Deletes an uploaded file once nothing points to it. Other URLs are ignored. */
export async function discardUpload(url: string) {
  const match = /^\/api\/media\/(audio|covers)\/([^/]+)$/.exec(url);
  const target = match && locate(match[1], match[2]);
  if (target) await unlink(target.file).catch(() => {});
}
