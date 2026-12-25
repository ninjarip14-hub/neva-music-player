"use client";
import { useState, type FormEvent } from "react";
import Icon from "@/components/ui/Icon";
import Popover, { MenuItem } from "@/components/ui/Popover";
import {
  addFiles,
  clearDevice,
  createPlaylist,
  deletePlaylist,
  disconnectFolder,
  findMusic,
  removeTrack,
  setSort,
  toggleLike,
  togglePlaylistTrack,
} from "@/lib/library/actions";
import { folderMode } from "@/lib/library/fs";
import { faCount } from "@/lib/text";
import type { SortKey, Track } from "@/lib/types";
import { useLibrary } from "@/stores/library";
import { playNext } from "@/stores/player";
import { toast } from "@/stores/toast";

interface MenuProps {
  anchor: HTMLElement;
  onClose: () => void;
}

export const FIXED_COLLECTIONS: Record<string, string> = {
  device: "آهنگ‌های دستگاه",
  liked: "پسندیده‌ها",
  site: "منتشرشده در نِوا",
};

export function CollectionMenu({ anchor, onClose }: MenuProps) {
  const { tracks, site, liked, sitePlaylists, myPlaylists, collection } = useLibrary();
  const open = (id: string) => () => {
    useLibrary.setState({ collection: id, query: "" });
    onClose();
  };
  const row = (id: string, title: string, count: number) => (
    <MenuItem key={id} checked={collection === id} hint={faCount(count)} onSelect={open(id)}>
      {title}
    </MenuItem>
  );
  return (
    <Popover anchor={anchor} onClose={onClose} label="فهرست‌ها">
      {row("device", FIXED_COLLECTIONS.device, tracks.size)}
      {row("liked", FIXED_COLLECTIONS.liked, liked.size)}
      {site.size > 0 && row("site", FIXED_COLLECTIONS.site, site.size)}
      {sitePlaylists.map((p) => row(`site:${p.id}`, p.title, p.trackKeys.length))}
      {myPlaylists.length > 0 && <hr />}
      {myPlaylists.map((p) => (
        <div key={p.id} className="flex items-center">
          <div className="min-w-0 flex-1">{row(`mine:${p.id}`, p.title, p.trackKeys.length)}</div>
          <button
            type="button"
            className="icon-btn is-small"
            aria-label={`حذف پلی‌لیست ${p.title}`}
            title="حذف پلی‌لیست"
            onClick={() => deletePlaylist(p.id)}
          >
            <Icon name="trash" size={17} />
          </button>
        </div>
      ))}
    </Popover>
  );
}

const SORTS: [SortKey, string][] = [
  ["added", "تازه‌ترین"],
  ["title", "نام آهنگ"],
  ["artist", "خواننده"],
];

export function SortMenu({ anchor, onClose }: MenuProps) {
  const sort = useLibrary((s) => s.sort);
  return (
    <Popover anchor={anchor} onClose={onClose} label="مرتب‌سازی" align="left">
      {SORTS.map(([key, label]) => (
        <MenuItem
          key={key}
          checked={sort === key}
          onSelect={() => {
            setSort(key);
            onClose();
          }}
        >
          {label}
        </MenuItem>
      ))}
    </Popover>
  );
}

export function SourceMenu({ anchor, onClose }: MenuProps) {
  const folders = useLibrary((s) => s.folders);
  const tracks = useLibrary((s) => s.tracks);
  const [sure, setSure] = useState(false);
  const mode = folderMode();
  const then = (run: () => unknown) => () => {
    void run();
    onClose();
  };
  const countIn = (id: string) => [...tracks.keys()].filter((key) => key.startsWith(`local:${id}:`)).length;

  return (
    <Popover anchor={anchor} onClose={onClose} label="افزودن آهنگ" align="left">
      {mode !== "files" && (
        <MenuItem icon="folder" onSelect={then(findMusic)}>
          افزودن پوشهٔ موسیقی
        </MenuItem>
      )}
      <MenuItem icon="note" onSelect={then(addFiles)}>
        انتخاب چند فایل
      </MenuItem>
      {folders.length > 0 && <hr />}
      {folders.map((folder) => (
        <div key={folder.id} className="menu-row">
          <span className="min-w-0 flex-1">
            <span className="block truncate">{folder.name}</span>
            <span className="block text-[12.5px] text-ink-2">{faCount(countIn(folder.id))} آهنگ</span>
          </span>
          <button
            type="button"
            className="icon-btn is-small"
            aria-label={`جدا کردن پوشهٔ ${folder.name}`}
            title="جدا کردن پوشه"
            onClick={() => void disconnectFolder(folder.id)}
          >
            <Icon name="close" size={17} />
          </button>
        </div>
      ))}
      {tracks.size > 0 && (
        <>
          <hr />
          <MenuItem icon="trash" danger onSelect={sure ? then(clearDevice) : () => setSure(true)}>
            {sure ? "برای پاک شدن دوباره بزن" : "پاک کردن همه از مرورگر"}
          </MenuItem>
          {sure && <p className="menu-note">فایل‌های روی دستگاهت دست نمی‌خورند.</p>}
        </>
      )}
    </Popover>
  );
}

export function SongMenu({ track, anchor, onClose }: MenuProps & { track: Track }) {
  const liked = useLibrary((s) => s.liked.has(track.key));
  const playlists = useLibrary((s) => s.myPlaylists);
  const collection = useLibrary((s) => s.collection);
  const [choosing, setChoosing] = useState(false);
  const inside = collection.startsWith("mine:") ? collection.slice(5) : null;
  const then = (run: () => unknown) => () => {
    void run();
    onClose();
  };

  if (choosing) {
    const create = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const title = String(new FormData(event.currentTarget).get("title")).trim();
      if (!title) return;
      createPlaylist(title, [track.key]);
      toast(`پلی‌لیست «${title}» ساخته شد.`);
      onClose();
    };
    return (
      <Popover anchor={anchor} onClose={onClose} label="افزودن به پلی‌لیست" align="left">
        <form onSubmit={create} className="menu-form">
          <input name="title" autoFocus autoComplete="off" maxLength={80} placeholder="پلی‌لیست تازه" aria-label="نام پلی‌لیست تازه" />
          <button type="submit" className="icon-btn is-small" aria-label="ساختن پلی‌لیست" title="ساختن پلی‌لیست">
            <Icon name="plus" size={18} />
          </button>
        </form>
        {playlists.map((p) => (
          <MenuItem
            key={p.id}
            icon="playlist"
            checked={p.trackKeys.includes(track.key)}
            onSelect={() => togglePlaylistTrack(p.id, track.key)}
          >
            {p.title}
          </MenuItem>
        ))}
      </Popover>
    );
  }

  return (
    <Popover anchor={anchor} onClose={onClose} label={track.title} align="left">
      <MenuItem
        icon="playNext"
        onSelect={then(() => {
          playNext(track.key);
          toast(`«${track.title}» آهنگ بعدی است.`);
        })}
      >
        بعد از این پخش شود
      </MenuItem>
      <MenuItem icon={liked ? "heartFilled" : "heart"} onSelect={then(() => toggleLike(track.key))}>
        {liked ? "برداشتن از پسندیده‌ها" : "پسندیدن"}
      </MenuItem>
      <MenuItem icon="playlistAdd" onSelect={() => setChoosing(true)}>
        افزودن به پلی‌لیست
      </MenuItem>
      {inside && (
        <MenuItem icon="close" onSelect={then(() => togglePlaylistTrack(inside, track.key))}>
          برداشتن از این پلی‌لیست
        </MenuItem>
      )}
      {track.key.startsWith("local:") && !inside && (
        <MenuItem icon="trash" onSelect={then(() => removeTrack(track))}>
          برداشتن از فهرست
        </MenuItem>
      )}
    </Popover>
  );
}
