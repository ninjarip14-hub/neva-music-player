const TEXT = { title: 200, artist: 200, album: 200, genre: 100, fileUrl: 1000, coverUrl: 1000 } as const;

export type TrackInput = Partial<Record<keyof typeof TEXT, string>> & { duration?: number };

/** Keeps only known fields, with the right type and length. */
export function readTrackInput(body: Record<string, unknown>): TrackInput {
  const input: TrackInput = {};
  for (const [name, max] of Object.entries(TEXT) as [keyof typeof TEXT, number][]) {
    const value = body[name];
    if (typeof value === "string") input[name] = value.trim().slice(0, max);
  }
  if (typeof body.duration === "number" && Number.isFinite(body.duration)) {
    input.duration = Math.max(0, Math.round(body.duration));
  }
  return input;
}
