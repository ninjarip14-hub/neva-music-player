"use client";
/* eslint-disable @next/next/no-img-element -- artwork comes from blob: URLs that next/image cannot load */
import { useEffect, useState } from "react";
import { artUrl, thumbUrl } from "@/lib/library/covers";
import { sleeveOf } from "@/lib/theme/palette";
import type { Track } from "@/lib/types";

const nudges = new Map<string, number>();

/** How far (in em) a letter has to move for its ink, not its line box, to sit in the middle. */
function nudge(letter: string): number {
  const known = nudges.get(letter);
  if (known !== undefined) return known;
  const font = '800 100px "Vazirmatn Variable"';
  const ctx = document.fonts.check(font, letter) && document.createElement("canvas").getContext("2d");
  if (!ctx) return 0;
  ctx.font = font;
  const m = ctx.measureText(letter);
  const ink = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  const box = (m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2;
  nudges.set(letter, (ink - box) / 100);
  return (ink - box) / 100;
}

/** For songs without a cover: a plain sleeve with the title's first letter. */
function Sleeve({ track }: { track: Track }) {
  const [paper, ink] = sleeveOf(track);
  const letter = ([...track.title].find((char) => /[\p{L}\p{N}]/u.test(char)) ?? "ن").toUpperCase();
  return (
    <span className="sleeve" style={{ background: paper, color: ink }} aria-hidden>
      <span style={{ translate: `0 ${nudge(letter)}em` }}>{letter}</span>
    </span>
  );
}

const Picture = ({ src }: { src: string }) => (
  <img src={src} alt="" className="art" decoding="async" draggable={false} />
);

export function Thumb({ track }: { track: Track }) {
  const url = track.coverUrl ?? (track.coverId && thumbUrl(track.coverId));
  return url ? <Picture src={url} /> : <Sleeve track={track} />;
}

export function Art({ track }: { track: Track }) {
  const { coverId, coverUrl } = track;
  const [full, setFull] = useState<{ id: string; url: string | null } | null>(null);
  useEffect(() => {
    if (!coverId) return;
    let live = true;
    void artUrl(coverId).then((url) => live && setFull({ id: coverId, url }));
    return () => {
      live = false;
    };
  }, [coverId]);

  if (coverUrl) return <Picture src={coverUrl} />;
  const url = coverId && ((full?.id === coverId && full.url) || thumbUrl(coverId));
  return url ? <Picture src={url} /> : <Sleeve track={track} />;
}
