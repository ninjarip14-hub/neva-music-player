import { dominantColors } from "@/lib/theme/color";

const THUMB = 112;
const ART = 720;
const SAMPLE = 48;

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;

function createCanvas(size: number): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(size, size);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return canvas;
}

function drawSquare(image: ImageBitmap, size: number) {
  const canvas = createCanvas(size);
  const ctx = canvas.getContext("2d", { willReadFrequently: size === SAMPLE }) as
    | OffscreenCanvasRenderingContext2D
    | CanvasRenderingContext2D;
  const side = Math.min(image.width, image.height);
  ctx.fillStyle = "#161616";
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
  return { canvas, ctx };
}

const toJpeg = (canvas: AnyCanvas, quality: number) =>
  "convertToBlob" in canvas
    ? canvas.convertToBlob({ type: "image/jpeg", quality })
    : new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode"))), "image/jpeg", quality),
      );

export interface CoverSet {
  thumb: Blob;
  art: Blob;
  colors: string[];
}

export async function makeCover(picture: Blob): Promise<CoverSet | null> {
  let image: ImageBitmap | null = null;
  try {
    image = await createImageBitmap(picture);
    const side = Math.min(image.width, image.height);
    const [thumb, art] = await Promise.all([
      toJpeg(drawSquare(image, THUMB).canvas, 0.82),
      toJpeg(drawSquare(image, Math.min(ART, side)).canvas, 0.86),
    ]);
    return { thumb, art, colors: colorsOf(image) };
  } catch {
    return null;
  } finally {
    image?.close();
  }
}

const colorsOf = (image: ImageBitmap) =>
  dominantColors(drawSquare(image, SAMPLE).ctx.getImageData(0, 0, SAMPLE, SAMPLE).data);

/** Colours for covers that live on the server. */
const remote = new Map<string, Promise<string[]>>();
export function colorsFromUrl(url: string): Promise<string[]> {
  let job = remote.get(url);
  if (!job) {
    job = fetch(url)
      .then((r) => r.blob())
      .then((blob) => createImageBitmap(blob))
      .then(colorsOf)
      .catch(() => []);
    remote.set(url, job);
  }
  return job;
}

/** Same artwork across an album is stored once. */
export async function hashPicture(picture: Blob): Promise<string> {
  const bytes = new Uint8Array(await picture.arrayBuffer());
  const step = Math.max(1, Math.floor(bytes.length / 4096));
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i += step) hash = Math.imul(hash ^ bytes[i], 0x01000193) >>> 0;
  return `${hash.toString(36)}-${bytes.length.toString(36)}`;
}
