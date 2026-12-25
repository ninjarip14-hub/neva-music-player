"use client";
import { useState, type FormEvent } from "react";
import Icon from "@/components/ui/Icon";
import { call, messageOf } from "@/lib/admin-api";
import { artistName, faCount } from "@/lib/text";
import type { ServerPlaylist } from "@/lib/types";
import { toast } from "@/stores/toast";
import type { AdminData } from "./Dashboard";
import { ConfirmButton, Switch, TextField } from "./parts";

const EMPTY = { title: "", isFeatured: true, trackIds: [] as number[] };

export default function PlaylistsPanel({ tracks, playlists, reload }: AdminData) {
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);

  const reset = () => {
    setForm(EMPTY);
    setEditing(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!form.title.trim()) return toast("نام پلی‌لیست را بنویس.");
    if (!form.trackIds.length) return toast("دست‌کم یک آهنگ انتخاب کن.");
    setBusy(true);
    try {
      if (editing === null) await call("/api/playlists", { method: "POST", body: form });
      else await call(`/api/playlists/${editing}`, { method: "PUT", body: form });
      toast(editing === null ? `پلی‌لیست «${form.title}» ساخته شد.` : "تغییرات ذخیره شد.");
      reset();
      await reload();
    } catch (error) {
      toast(messageOf(error));
    } finally {
      setBusy(false);
    }
  };

  const edit = (p: ServerPlaylist) => {
    setEditing(p.id);
    setForm({ title: p.title, isFeatured: p.isFeatured, trackIds: p.tracks.map((t) => t.id) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const drop = async (p: ServerPlaylist) => {
    try {
      await call(`/api/playlists/${p.id}`, { method: "DELETE" });
      if (editing === p.id) reset();
      toast(`پلی‌لیست «${p.title}» حذف شد.`);
      await reload();
    } catch (error) {
      toast(messageOf(error));
    }
  };

  if (!tracks.length) {
    return <p className="panel leading-8 text-ink-2">اول در بخش «آهنگ‌ها» چند آهنگ منتشر کن، بعد از آن‌ها پلی‌لیست بساز.</p>;
  }

  return (
    <div className="grid gap-4">
      <form onSubmit={submit} className="panel grid gap-4">
        <h2 className="!mb-0">{editing === null ? "پلی‌لیست تازه" : "ویرایش پلی‌لیست"}</h2>
        <TextField label="نام پلی‌لیست" maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <fieldset>
          <legend className="label">آهنگ‌ها به ترتیب انتخاب</legend>
          <div className="grid max-h-72 gap-1 overflow-y-auto sm:grid-cols-2">
            {tracks.map((t) => {
              const place = form.trackIds.indexOf(t.id) + 1;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="checkbox"
                  aria-checked={place > 0}
                  className="menu-item"
                  onClick={() =>
                    setForm({
                      ...form,
                      trackIds: place ? form.trackIds.filter((id) => id !== t.id) : [...form.trackIds, t.id],
                    })
                  }
                >
                  <span className="grid h-6 w-6 flex-none place-items-center rounded-full bg-white/10 text-[13px]">
                    {place ? faCount(place) : <Icon name="plus" size={14} />}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {t.title} <span className="text-ink-2">{artistName(t.artist)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
        <Switch
          label="نمایش در پلیر"
          hint="بازدیدکننده‌ها آن را در منوی فهرست‌ها می‌بینند."
          checked={form.isFeatured}
          onChange={(isFeatured) => setForm({ ...form, isFeatured })}
        />
        <div className="flex gap-2">
          <button type="submit" className="btn btn-accent" disabled={busy}>
            {editing === null ? "ساختن پلی‌لیست" : "ذخیرهٔ تغییرات"}
          </button>
          {editing !== null && (
            <button type="button" className="btn" onClick={reset}>
              انصراف
            </button>
          )}
        </div>
      </form>
      {playlists.length > 0 && (
        <ul className="panel">
          {playlists.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5">
              <span className="min-w-[40%] flex-1">
                <span className="block truncate font-medium">{p.title}</span>
                <span className="block text-sm text-ink-2">
                  {faCount(p.tracks.length)} آهنگ{p.isFeatured ? "" : "، پنهان"}
                </span>
              </span>
              <button type="button" className="btn" onClick={() => edit(p)}>
                ویرایش
              </button>
              <ConfirmButton question="حذف شود؟" onConfirm={() => void drop(p)}>
                حذف
              </ConfirmButton>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
