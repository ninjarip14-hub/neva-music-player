"use client";
/* eslint-disable @next/next/no-img-element -- previews are blob: URLs */
import { useEffect, useRef, useState, type FormEvent } from "react";
import Icon from "@/components/ui/Icon";
import { call, messageOf, upload } from "@/lib/admin-api";
import { AUDIO_ACCEPT, isSong } from "@/lib/library/fs";
import { readTags } from "@/lib/library/tags";
import { artistName, fa, faCount, faTime, normalize } from "@/lib/text";
import type { ServerTrack } from "@/lib/types";
import { toast } from "@/stores/toast";
import type { AdminData } from "./Dashboard";
import { ConfirmButton, TextField } from "./parts";

const GENRES = ["پاپ", "سنتی", "تلفیقی", "رپ", "راک", "الکترونیک", "بی‌کلام", "محلی", "جز", "کلاسیک"];
const EMPTY = { title: "", artist: "", album: "", genre: "", duration: 0, fileUrl: "", coverUrl: "" };
type Form = typeof EMPTY;

export default function TracksPanel({ tracks, reload }: AdminData) {
  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState<number | null>(null);
  const [audio, setAudio] = useState<File | null>(null);
  const [cover, setCover] = useState<Blob | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const top = useRef<HTMLFormElement>(null);

  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const showCover = (blob: Blob | null) => {
    setCover(blob);
    setPreview(blob ? URL.createObjectURL(blob) : null);
  };

  const set = (name: keyof Form) => ({
    value: String(form[name]),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [name]: event.target.value }),
  });

  const reset = () => {
    setForm(EMPTY);
    setEditing(null);
    setAudio(null);
    showCover(null);
  };

  /** Whatever the file already knows about itself is filled in. */
  const chooseAudio = async (file: File | undefined) => {
    if (!file) return;
    if (!isSong(file.name)) return toast("فایل باید MP3، M4A، FLAC، WAV یا OGG باشد.");
    setAudio(file);
    const tags = await readTags(file, file.name);
    setForm((old) => ({
      ...old,
      title: old.title || tags.title,
      artist: old.artist || tags.artist,
      album: old.album || tags.album,
      genre: old.genre || tags.genre,
      duration: Math.round(tags.duration),
    }));
    if (tags.picture && !cover && !form.coverUrl) showCover(tags.picture);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!audio && !form.fileUrl) return toast("اول فایل آهنگ را انتخاب کن.");
    if (!form.title.trim()) return toast("نام آهنگ را بنویس.");
    setProgress(0);
    try {
      const body = { ...form };
      if (audio) body.fileUrl = await upload("audio", audio, setProgress);
      if (cover) {
        const extension = cover.type.includes("png") ? "png" : cover.type.includes("webp") ? "webp" : "jpg";
        body.coverUrl = await upload("cover", cover instanceof File ? cover : new File([cover], `cover.${extension}`));
      }
      if (editing === null) await call("/api/tracks", { method: "POST", body });
      else await call(`/api/tracks/${editing}`, { method: "PATCH", body });
      toast(editing === null ? `«${body.title}» منتشر شد.` : "تغییرات ذخیره شد.");
      reset();
      await reload();
    } catch (error) {
      toast(messageOf(error));
    } finally {
      setProgress(null);
    }
  };

  const edit = (track: ServerTrack) => {
    const { title, artist, album, genre, duration, fileUrl, coverUrl } = track;
    setForm({ title, artist, album, genre, duration, fileUrl, coverUrl });
    setEditing(track.id);
    setAudio(null);
    showCover(null);
    top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const drop = async (track: ServerTrack) => {
    try {
      await call(`/api/tracks/${track.id}`, { method: "DELETE" });
      if (editing === track.id) reset();
      toast(`«${track.title}» حذف شد.`);
      await reload();
    } catch (error) {
      toast(messageOf(error));
    }
  };

  const term = normalize(query.trim());
  const shown = tracks.filter((t) => !term || normalize(`${t.title} ${t.artist} ${t.album}`).includes(term));
  const picture = preview ?? (form.coverUrl || null);
  const busy = progress !== null;

  return (
    <div className="grid gap-4">
      <form ref={top} onSubmit={submit} className="panel grid scroll-mt-4 gap-5">
        <h2 className="!mb-0">{editing === null ? "آهنگ تازه" : "ویرایش آهنگ"}</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
          <label
            className="flex min-h-[84px] cursor-pointer items-center gap-4 rounded-2xl bg-white/[.09] px-5 focus-within:outline-2 focus-within:outline-accent"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void chooseAudio(event.dataTransfer.files[0]);
            }}
          >
            <input type="file" accept={AUDIO_ACCEPT} className="sr-only" onChange={(e) => void chooseAudio(e.target.files?.[0])} />
            <Icon name="upload" />
            <span className="min-w-0">
              <span className="block truncate font-medium">
                {audio?.name ?? (form.fileUrl ? "تعویض فایل آهنگ" : "انتخاب فایل آهنگ")}
              </span>
              <span className="block text-sm text-ink-2">
                {form.duration ? faTime(form.duration) : "MP3، M4A، FLAC، WAV یا OGG تا ۶۰ مگابایت"}
              </span>
            </span>
          </label>
          <label className="grid h-[84px] w-[84px] cursor-pointer place-items-center overflow-hidden rounded-2xl bg-white/[.09] text-ink-2 focus-within:outline-2 focus-within:outline-accent">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-label="انتخاب کاور"
              onChange={(event) => event.target.files?.[0] && showCover(event.target.files[0])}
            />
            {picture ? <img src={picture} alt="کاور" className="art" /> : <span className="grid place-items-center gap-1 text-sm"><Icon name="image" />کاور</span>}
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="نام آهنگ" maxLength={200} {...set("title")} />
          <TextField label="خواننده" maxLength={200} {...set("artist")} />
          <TextField label="آلبوم" maxLength={200} {...set("album")} />
          <TextField label="ژانر" maxLength={100} list="genres" {...set("genre")} />
          <datalist id="genres">
            {[...new Set([...GENRES, ...tracks.map((t) => t.genre).filter(Boolean)])].map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn btn-accent" disabled={busy}>
            {busy
              ? progress > 0 && progress < 1
                ? `در حال آپلود، ${fa(Math.round(progress * 100))}٪`
                : "در حال ذخیره…"
              : editing === null
                ? "انتشار آهنگ"
                : "ذخیرهٔ تغییرات"}
          </button>
          {(editing !== null || audio) && !busy && (
            <button type="button" className="btn" onClick={reset}>
              انصراف
            </button>
          )}
        </div>
      </form>

      <section className="panel">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="!mb-0">{faCount(tracks.length)} آهنگ منتشرشده</h2>
          {tracks.length > 6 && (
            <input
              type="search"
              className="field !w-56"
              placeholder="جستجو"
              aria-label="جستجو در آهنگ‌های منتشرشده"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
        </div>
        {!tracks.length && (
          <p className="leading-8 text-ink-2">هنوز آهنگی منتشر نشده. آهنگی که اینجا منتشر کنی برای همهٔ بازدیدکننده‌ها پخش می‌شود.</p>
        )}
        <ul>
          {shown.map((t) => (
            <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
              <span className="thumb grid place-items-center bg-white/10 text-ink-2">
                {t.coverUrl ? <img src={t.coverUrl} alt="" className="art" loading="lazy" /> : <Icon name="note" />}
              </span>
              <span className="min-w-[40%] flex-1">
                <span className="block truncate font-medium">{t.title}</span>
                <span className="block truncate text-sm text-ink-2">
                  {[artistName(t.artist), t.genre, `${faCount(t.playCount)} بار پخش`].filter(Boolean).join("، ")}
                </span>
              </span>
              <span className="flex gap-2">
                <button type="button" className="btn" onClick={() => edit(t)}>
                  ویرایش
                </button>
                <ConfirmButton question="حذف شود؟" onConfirm={() => void drop(t)}>
                  حذف
                </ConfirmButton>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
