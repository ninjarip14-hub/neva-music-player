"use client";
import { useEffect, useRef } from "react";
import { getEngine } from "@/lib/audio/engine";
import { GHOSTS, VibratingString } from "@/lib/audio/string";
import { motionAllowed } from "@/lib/hooks";
import { faTime } from "@/lib/text";
import { css, light, stepLight } from "@/lib/theme/light";
import { useLibrary } from "@/stores/library";
import { playhead, seek, useClock, usePlayer } from "@/stores/player";

/** Half the width of the range input's thumb, so pointer and playhead agree. */
const INSET = 9;

interface Props {
  /** idle: an open string to pluck. seek: the played part of the song vibrates. */
  mode: "idle" | "seek";
  interactive?: boolean;
}

export default function StringBar({ mode, interactive = true }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const duration = usePlayer((s) => s.duration);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const string = new VibratingString();
    const still = !motionAllowed();
    let width = 0;
    let height = 0;
    let top = 0;

    const measure = () => {
      const rect = canvas.getBoundingClientRect();
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      width = rect.width;
      height = rect.height;
      top = rect.top + rect.height / 2;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineCap = "round";
    };
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(canvas);

    const cleanups: (() => void)[] = [() => watch.disconnect()];
    let head = mode === "idle" ? 1 : playhead() / (usePlayer.getState().duration || 1);
    let dot = 5;

    if (mode === "idle" && !still) {
      let y = -1;
      const onMove = (event: PointerEvent) => {
        top = canvas.getBoundingClientRect().top + height / 2;
        const crossed = y >= 0 && (y - top) * (event.clientY - top) <= 0 && y !== event.clientY;
        if (crossed) string.pluck(event.clientX / width, Math.min(0.75, 0.2 + Math.abs(event.clientY - y) / 60));
        y = event.clientY;
      };
      window.addEventListener("pointermove", onMove);
      const hello = setTimeout(() => string.pluck(0.28, 0.6), 700);
      cleanups.push(() => window.removeEventListener("pointermove", onMove), () => clearTimeout(hello));
    }
    if (!still) {
      cleanups.push(
        useLibrary.subscribe((s, before) => {
          if (s.scan && s.tracks.size > before.tracks.size) string.pluck(0.1 + Math.random() * 0.8, 0.28);
        }),
        usePlayer.subscribe((s, before) => {
          if (s.playing && !before.playing) string.pluck(0.2, 0.5);
        }),
      );
    }

    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      stepLight(now);

      const { playing, duration: length } = usePlayer.getState();
      const bands = playing && !getEngine().audio.paused ? getEngine().bands() : null;
      light.level += ((bands?.[0] ?? 0) - light.level) * (1 - Math.exp(-dt * 9));
      string.step(dt, still || mode === "idle" ? null : bands);

      const { scrub } = useClock.getState();
      const target = mode === "idle" ? 1 : Math.min(1, (scrub ?? playhead()) / (length || 1));
      head += (target - head) * (1 - Math.exp(-dt * (scrub === null ? 12 : 40)));

      const x = mode === "idle" && head > 0.995 ? width : INSET + head * (width - INSET * 2);
      const mid = height / 2;
      ctx.clearRect(0, 0, width, height);

      if (x < width) {
        ctx.beginPath();
        ctx.moveTo(x, mid);
        ctx.lineTo(width, mid);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "rgb(255 255 255 / .3)";
        ctx.stroke();
      }

      const points = Math.max(2, Math.ceil(x / 6));
      const reach = Math.min(height * 0.46, x * 0.1); // a short string cannot swing far
      for (let ghost = string.energy > 0.01 ? GHOSTS - 1 : 0; ghost >= 0; ghost--) {
        ctx.beginPath();
        for (let i = 0; i <= points; i++) {
          const at = i / points;
          const y = mid + Math.max(-1, Math.min(1, string.at(at, ghost))) * reach;
          if (i) ctx.lineTo(at * x, y);
          else ctx.moveTo(0, y);
        }
        ctx.lineWidth = ghost ? 1.25 : 2;
        ctx.strokeStyle = css(light.now.accent, ghost ? 0.42 - ghost * 0.08 : 1);
        ctx.stroke();
      }

      if (mode === "seek" && interactive) {
        const input = inputRef.current;
        const near = scrub !== null || input?.matches(":hover, :focus-visible");
        dot += ((near ? 8.5 : 5.5) - dot) * (1 - Math.exp(-dt * 16));
        ctx.beginPath();
        ctx.arc(x, mid, dot, 0, Math.PI * 2);
        ctx.fillStyle = css(light.now.accent);
        ctx.fill();
        if (input?.matches(":focus-visible")) {
          ctx.beginPath();
          ctx.arc(x, mid, dot + 5, 0, Math.PI * 2);
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
    };
    frame = requestAnimationFrame(tick);
    cleanups.push(() => cancelAnimationFrame(frame));
    return () => cleanups.forEach((run) => run());
  }, [mode, interactive]);

  useEffect(() => {
    const input = inputRef.current;
    if (!input) return;
    const show = ({ time, scrub }: { time: number; scrub: number | null }) => {
      if (scrub === null) input.value = String(time);
      input.setAttribute("aria-valuetext", `${faTime(scrub ?? time)} از ${faTime(duration)}`);
    };
    show(useClock.getState());
    const commit = () => {
      seek(Number(input.value));
      useClock.setState({ scrub: null });
    };
    input.addEventListener("change", commit);
    const unsubscribe = useClock.subscribe(show);
    return () => {
      input.removeEventListener("change", commit);
      unsubscribe();
    };
  }, [duration, mode, interactive]);

  return (
    <div className="string" dir="ltr">
      <canvas ref={canvasRef} aria-hidden />
      {mode === "seek" && interactive && (
        <input
          ref={inputRef}
          type="range"
          min={0}
          max={duration || 1}
          step={0.1}
          defaultValue={0}
          aria-label="جای پخش در آهنگ"
          onInput={(event) => useClock.setState({ scrub: Number(event.currentTarget.value) })}
          onKeyDown={(event) => {
            const jump = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[event.key];
            if (!jump) return;
            event.preventDefault();
            event.stopPropagation();
            seek(useClock.getState().time + jump);
          }}
        />
      )}
    </div>
  );
}
