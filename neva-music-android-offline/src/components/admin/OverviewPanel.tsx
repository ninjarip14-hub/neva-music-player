"use client";
import { faCount } from "@/lib/text";
import type { AdminData } from "./Dashboard";

const when = new Intl.DateTimeFormat("fa-IR", { day: "numeric", month: "long", year: "numeric" });

export default function OverviewPanel({ tracks, playlists }: AdminData) {
  const sum = (pick: "playCount" | "likeCount") => tracks.reduce((total, t) => total + t[pick], 0);
  const numbers: [string, number][] = [
    ["آهنگ منتشرشده", tracks.length],
    ["پلی‌لیست", playlists.length],
    ["بار پخش", sum("playCount")],
    ["پسند", sum("likeCount")],
  ];
  const genres = Object.entries(
    tracks.reduce<Record<string, number>>((all, { genre }) => {
      const name = genre || "بدون ژانر";
      return { ...all, [name]: (all[name] ?? 0) + 1 };
    }, {}),
  ).sort((a, b) => b[1] - a[1]);

  return (
    <div className="grid gap-4">
      <dl className="panel grid grid-cols-2 gap-6 sm:grid-cols-4">
        {numbers.map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse">
            <dt className="text-sm text-ink-2">{label}</dt>
            <dd className="text-4xl font-extrabold">{faCount(value)}</dd>
          </div>
        ))}
      </dl>
      {tracks.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="panel">
            <h2>آخرین آپلودها</h2>
            <ul className="grid gap-3">
              {tracks.slice(0, 6).map((t) => (
                <li key={t.id} className="flex justify-between gap-4">
                  <span className="truncate font-medium">{t.title}</span>
                  <span className="flex-none text-sm text-ink-2">{when.format(new Date(t.createdAt))}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel">
            <h2>ژانرها</h2>
            <ul className="grid gap-3">
              {genres.map(([name, count]) => (
                <li key={name}>
                  <span className="flex justify-between">
                    <span className="font-medium">{name}</span>
                    <span className="text-ink-2">{faCount(count)}</span>
                  </span>
                  <span
                    className="mt-1.5 block h-[3px] rounded-full bg-accent"
                    style={{ width: `${(count / genres[0][1]) * 100}%` }}
                  />
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
