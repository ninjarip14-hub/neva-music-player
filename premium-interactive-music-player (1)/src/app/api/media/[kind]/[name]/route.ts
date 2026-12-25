import { open, stat } from "fs/promises";
import { locate } from "@/lib/uploads";

const CHUNK = 128 * 1024;

function streamFile(file: string, start: number, end: number): ReadableStream<Uint8Array> {
  let handle: Awaited<ReturnType<typeof open>> | undefined;
  let position = start;
  return new ReadableStream({
    async pull(controller) {
      handle ??= await open(file, "r");
      const size = Math.min(CHUNK, end - position + 1);
      const { bytesRead, buffer } = size > 0
        ? await handle.read(new Uint8Array(size), 0, size, position)
        : { bytesRead: 0, buffer: new Uint8Array() };
      if (!bytesRead) {
        await handle.close();
        controller.close();
        return;
      }
      position += bytesRead;
      controller.enqueue(buffer.subarray(0, bytesRead));
    },
    async cancel() {
      await handle?.close();
    },
  });
}

async function serve(request: Request, params: Promise<{ kind: string; name: string }>, withBody: boolean) {
  const { kind, name } = await params;
  const target = locate(kind, name);
  const info = target && (await stat(target.file).catch(() => null));
  if (!target || !info?.isFile()) return new Response(null, { status: 404 });

  const headers = new Headers({
    "Content-Type": target.type,
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  });

  // Browsers ask for parts of the file when the listener jumps around in a song.
  const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
  let start = 0;
  let end = info.size - 1;
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      if (range[2]) end = Math.min(end, Number(range[2]));
    } else {
      start = Math.max(0, info.size - Number(range[2]));
    }
    if (start > end) {
      return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${info.size}` } });
    }
    headers.set("Content-Range", `bytes ${start}-${end}/${info.size}`);
  }
  headers.set("Content-Length", String(end - start + 1));
  return new Response(withBody ? streamFile(target.file, start, end) : null, {
    status: headers.has("Content-Range") ? 206 : 200,
    headers,
  });
}

type Context = { params: Promise<{ kind: string; name: string }> };
export const GET = (request: Request, { params }: Context) => serve(request, params, true);
export const HEAD = (request: Request, { params }: Context) => serve(request, params, false);
